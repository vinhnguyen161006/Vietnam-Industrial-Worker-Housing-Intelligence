import hashlib
import json
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

from app.etl.parks import HOUSING_COLUMNS, PARK_COLUMNS, read_table
from app.etl.paths import BOUNDARY_OUTPUT_PATH, HOUSING_PATH, NOMINATIM_DIR, PARKS_PATH

ROMAN_TO_ARABIC = {"I": "1", "II": "2", "III": "3", "IV": "4", "V": "5", "VI": "6"}
PARK_PREFIX = re.compile(r"^(khu công nghiệp|kcn)\s+")
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
METRIC_CRS = 3405
REQUEST_PAUSE_SECONDS = 1.2
OSM_NOTE = "Coordinates from OpenStreetMap via Nominatim (ODbL), place_id {place_id}."
AREA_NOTE = "Area estimated from the OpenStreetMap polygon."


def mainland_bounds(geometry: BaseGeometry) -> tuple[float, float, float, float]:
    parts = list(getattr(geometry, "geoms", [geometry]))
    return max(parts, key=lambda part: part.area).bounds


def search(query: str, bounds: tuple[float, float, float, float], cache_dir: Path = NOMINATIM_DIR) -> list[dict]:
    minx, miny, maxx, maxy = bounds
    params = {
        "q": query,
        "format": "jsonv2",
        "countrycodes": "vn",
        "viewbox": f"{minx},{maxy},{maxx},{miny}",
        "bounded": "1",
        "limit": "10",
        "polygon_geojson": "1",
    }
    url = f"{NOMINATIM_URL}?{urllib.parse.urlencode(params)}"
    cache_path = cache_dir / f"{hashlib.sha1(url.encode()).hexdigest()}.json"
    if cache_path.exists():
        return json.loads(cache_path.read_text(encoding="utf-8"))["results"]
    request = urllib.request.Request(url, headers={"User-Agent": os.environ.get("NOMINATIM_USER_AGENT", "viwhi-etl/0.1")})
    with urllib.request.urlopen(request, timeout=60) as response:
        results = json.load(response)
    time.sleep(REQUEST_PAUSE_SECONDS)
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps({"query": query, "url": url, "results": results}, ensure_ascii=False), encoding="utf-8")
    return results


def result_geometry(result: dict) -> BaseGeometry:
    if "geojson" in result:
        return shape(result["geojson"])
    return Point(float(result["lon"]), float(result["lat"]))


def is_industrial(result: dict) -> bool:
    return result.get("category") == "landuse" and result.get("type") == "industrial"


def name_key(name: str) -> str:
    words = PARK_PREFIX.sub("", name.lower()).replace("-", " ").split()
    return "".join(ROMAN_TO_ARABIC.get(word.upper(), word) for word in words)


def pick(results: list[dict], province: BaseGeometry, industrial_only: bool, query: str | None = None) -> dict | None:
    inside = [result for result in results if province.contains(result_geometry(result).representative_point())]
    if industrial_only:
        inside = [result for result in inside if is_industrial(result)]
    if query is not None:
        inside = [result for result in inside if name_key(query) in name_key(result.get("name") or "")]
    return inside[0] if inside else None


def area_ha(geometry: BaseGeometry) -> float:
    return float(gpd.GeoSeries([geometry], crs=4326).to_crs(METRIC_CRS).area.iloc[0] / 10000)




def park_query(name: str) -> str:
    lowered = name.lower()
    return name if lowered.startswith("khu công nghiệp") or lowered.startswith("kcn") else f"Khu công nghiệp {name}"


def park_queries(name: str) -> list[str]:
    arabic = " ".join(ROMAN_TO_ARABIC.get(word, word) for word in name.split(" "))
    head = name.split(" - ")[0]
    candidates = [name, arabic, head, " ".join(ROMAN_TO_ARABIC.get(word, word) for word in head.split(" "))]
    return list(dict.fromkeys(park_query(candidate) for candidate in candidates))


def append_note(current: str, note: str) -> str:
    return f"{current} {note}".strip() if current else note


def fill_table(
    frame: pd.DataFrame,
    provinces: dict[str, BaseGeometry],
    query_of,
    industrial_only: bool,
    fill_area: bool,
    searcher=search,
) -> tuple[pd.DataFrame, list[str]]:
    skipped = []
    frame = frame.copy()
    for index, row in frame.iterrows():
        if row["latitude"] != "" and (not fill_area or row["area_ha"] != ""):
            continue
        province = provinces.get(row["province_code"])
        if province is None:
            skipped.append(f"{row['name']}: unknown province {row['province_code']}")
            continue
        result = next(
            (found for query in query_of(row["name"]) if (found := pick(searcher(query, mainland_bounds(province)), province, industrial_only, query if industrial_only else None))),
            None,
        )
        if result is None:
            skipped.append(f"{row['name']}: no match inside province {row['province_code']}")
            continue
        geometry = result_geometry(result)
        point = geometry.representative_point()
        if row["latitude"] == "":
            frame.at[index, "latitude"] = f"{point.y:.6f}"
            frame.at[index, "longitude"] = f"{point.x:.6f}"
            frame.at[index, "row_notes"] = append_note(row["row_notes"], OSM_NOTE.format(place_id=result["place_id"]))
        if fill_area and row["area_ha"] == "" and geometry.geom_type in {"Polygon", "MultiPolygon"}:
            frame.at[index, "area_ha"] = f"{area_ha(geometry):.1f}"
            frame.at[index, "row_notes"] = append_note(frame.at[index, "row_notes"], AREA_NOTE)
    return frame, skipped


def load_province_geometries(path: Path = BOUNDARY_OUTPUT_PATH) -> dict[str, BaseGeometry]:
    boundaries = gpd.read_file(path)
    return dict(zip(boundaries["province_code"].astype(str), boundaries.geometry))


def run() -> None:
    provinces = load_province_geometries()
    for path, columns, query_of, industrial_only, fill_area in (
        (PARKS_PATH, PARK_COLUMNS, park_queries, True, True),
        (HOUSING_PATH, HOUSING_COLUMNS, lambda name: [name], False, False),
    ):
        frame = read_table(path, columns)
        if frame.empty:
            print(f"WARNING geocode: {path.name} missing or empty")
            continue
        filled, skipped = fill_table(frame, provinces, query_of, industrial_only, fill_area)
        filled.to_csv(path, index=False, encoding="utf-8")
        located = int((filled["latitude"] != "").sum())
        print(f"geocoded {path.name}: {located} of {len(filled)} rows have coordinates")
        for message in skipped:
            print(f"WARNING geocode: {message}")
