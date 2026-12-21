import re
import unicodedata
from datetime import date
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pyogrio
from shapely.geometry import Point
from shapely.ops import unary_union
from shapely.validation import make_valid

from app.core.config import get_settings
from app.etl.download import fetch_with_retry
from app.etl.parks import PARK_COLUMNS, load_parks
from app.etl.paths import BOUNDARY_OUTPUT_PATH, OSM_PBF_PATH, PARKS_OSM_PATH, PARKS_PATH

GEOFABRIK_URL = "https://download.geofabrik.de/asia/vietnam-latest.osm.pbf"
AREA_CRS = "EPSG:3405"
MIN_AREA_HA = 10.0
PARK_PREFIXES = ("khu cong nghiep", "kcn")
EXCLUDED_WORDS = ("chat thai",)
EXTENSION_SUFFIX = "mo rong"
ROMAN = {"i": "1", "ii": "2", "iii": "3", "iv": "4", "v": "5", "vi": "6"}
PREFIX_PATTERN = re.compile(r"^\s*(khu\s+công\s+nghiệp|khu\s+cong\s+nghiep|kcn)\b[\s:\-–]*", re.IGNORECASE)
SOURCE = {
    "source_name": "OpenStreetMap Vietnam extract (Geofabrik), industrial park polygons",
    "publisher": "OpenStreetMap contributors via Geofabrik",
    "source_url": GEOFABRIK_URL,
    "license": "ODbL 1.0",
    "confidence_level": "C",
    "data_status": "derived",
    "data_description": "Polygons tagged landuse=industrial whose name starts with Khu công nghiệp or KCN; point on surface and polygon area",
    "file_format": "OSM PBF (filtered to CSV)",
    "notes": "Area from the OpenStreetMap polygon (EPSG:3405). Occupancy is not published; the model uses 1 as a level D default. Parks of the hand-entered table are excluded",
}


def fold(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    text = "".join(char for char in unicodedata.normalize("NFD", text) if unicodedata.category(char) != "Mn")
    return re.sub(r"\s+", " ", text.lower()).strip()


def is_park_name(name: object) -> bool:
    if not isinstance(name, str):
        return False
    folded = fold(name)
    return any(folded.startswith(prefix + " ") for prefix in PARK_PREFIXES)


def strip_prefix(name: str) -> str:
    return PREFIX_PATTERN.sub("", unicodedata.normalize("NFC", name)).strip()


def normalise_park_name(name: str) -> str:
    folded = fold(name)
    for prefix in PARK_PREFIXES:
        if folded.startswith(prefix + " "):
            folded = folded[len(prefix) + 1 :]
            break
    words = re.sub(r"[^a-z0-9]+", " ", folded).split()
    return " ".join(ROMAN.get(word, word) for word in words)


def base_name(key: str) -> str:
    return key.removesuffix(EXTENSION_SUFFIX).strip()


def osm_reference(row) -> tuple[str, str]:
    if row.osm_way_id is not None and not pd.isna(row.osm_way_id):
        return "way", str(row.osm_way_id)
    return "relation", str(row.osm_id)


def csv_matches(csv_parks: pd.DataFrame) -> tuple[dict[str, set[str]], dict[str, list[Point]]]:
    names: dict[str, set[str]] = {}
    points: dict[str, list[Point]] = {}
    for row in csv_parks.itertuples():
        names.setdefault(row.province_code, set()).add(normalise_park_name(row.name))
        if not pd.isna(row.latitude) and not pd.isna(row.longitude) and row.latitude != "" and row.longitude != "":
            points.setdefault(row.province_code, []).append(Point(float(row.longitude), float(row.latitude)))
    return names, points


def select_parks(polygons: gpd.GeoDataFrame, provinces: gpd.GeoDataFrame, csv_parks: pd.DataFrame, retrieved: date) -> pd.DataFrame:
    named = polygons[polygons["name"].map(is_park_name)].copy()
    named = named[~named["name"].map(lambda name: any(word in fold(name) for word in EXCLUDED_WORDS))]
    if named.empty:
        return pd.DataFrame(columns=PARK_COLUMNS)
    named["geometry"] = named.geometry.map(make_valid)
    named["kind"], named["ref"] = zip(*(osm_reference(row) for row in named.itertuples()))
    named["key"] = named["name"].map(normalise_park_name)
    named["area_m2"] = named.to_crs(AREA_CRS).area
    points = gpd.GeoDataFrame(named[["key"]], geometry=named.representative_point(), crs=named.crs)
    joined = gpd.sjoin(points, provinces[["province_code", "geometry"]], how="inner", predicate="within")
    named = named.loc[joined.index].assign(province_code=joined["province_code"].values)
    csv_names, csv_points = csv_matches(csv_parks)
    rows = []
    for (province, key), group in named.groupby(["province_code", "key"], sort=True):
        shape = unary_union(list(group.geometry))
        known = csv_names.get(province, set())
        if key in known or base_name(key) in known or any(shape.contains(point) for point in csv_points.get(province, [])):
            continue
        area_ha = float(group["area_m2"].sum()) / 10000
        if area_ha < MIN_AREA_HA:
            continue
        largest = group.loc[group["area_m2"].idxmax()]
        label = shape.representative_point()
        objects = ", ".join(f"https://www.openstreetmap.org/{row.kind}/{row.ref}" for row in group.itertuples())
        rows.append(
            {
                "park_code": f"{province}-osm-{largest['kind'][0]}{largest['ref']}",
                "province_code": province,
                "name": strip_prefix(largest["name"]),
                "status": "operating",
                "area_ha": round(area_ha, 2),
                "occupancy": "",
                "latitude": round(label.y, 6),
                "longitude": round(label.x, 6),
                "row_notes": f"OpenStreetMap object(s): {objects}. Area summed over {len(group)} polygon(s); status assumed operating.",
                "reference_year": retrieved.year,
                "access_date": retrieved.isoformat(),
                **SOURCE,
            }
        )
    return pd.DataFrame(rows, columns=PARK_COLUMNS)


def read_polygons(path: Path) -> gpd.GeoDataFrame:
    return pyogrio.read_dataframe(path, layer="multipolygons", where="landuse = 'industrial'", columns=["osm_id", "osm_way_id", "name"])


def run() -> None:
    if not OSM_PBF_PATH.exists():
        fetch_with_retry(GEOFABRIK_URL, OSM_PBF_PATH)
    provinces = gpd.read_file(BOUNDARY_OUTPUT_PATH)
    provinces["province_code"] = provinces["province_code"].astype(str)
    provinces = provinces[provinces["province_code"] == get_settings().focus_province]
    csv_parks = load_parks(PARKS_PATH)
    polygons = read_polygons(OSM_PBF_PATH)
    retrieved = date.fromtimestamp(OSM_PBF_PATH.stat().st_mtime)
    frame = select_parks(polygons, provinces, csv_parks, retrieved)
    PARKS_OSM_PATH.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(PARKS_OSM_PATH, index=False)
    counts = frame.groupby("province_code").size().to_dict()
    print(f"wrote {len(frame)} OpenStreetMap parks to {PARKS_OSM_PATH} ({len(counts)} provinces): {counts}")
