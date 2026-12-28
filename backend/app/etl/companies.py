import json
from collections.abc import Callable
from datetime import date
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import Point
from shapely.geometry.base import BaseGeometry

from geoalchemy2.shape import from_shape
import pyogrio
from sqlalchemy import insert, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.etl.geocode import search as nominatim_search
from app.etl.industry import classify_industry
from app.etl.osm_layers import province_polygon
from app.etl.osm_parks import fold, normalise_park_name
from app.etl.paths import COMPANIES_PATH, DIRECTORY_COMPANIES_PATH, OSM_LAYERS_PATH, OSM_PBF_PATH
from app.models import Company, IndustrialPark
from app.taxonomy import INDUSTRIES

COMPANY_COLUMNS = ["name", "industry", "address", "park_name", "latitude", "longitude", "location_precision", "source_url", "access_date"]
REQUIRED_COLUMNS = [column for column in COMPANY_COLUMNS if column != "location_precision"]
PRECISIONS = {"exact", "address", "park"}
MATCH_DISTANCE_M = 300.0
SNAP_TO_COMMUNE_M = 100.0
METRIC_CRS = "EPSG:3405"
COMPANY_PARK_POINTS = {
    "minh hung han quoc": Point(106.615327, 11.488252),
    "minh hung 3": Point(106.605153, 11.482467),
    "chon thanh 1": Point(106.604073, 11.391844),
    "nam dong phu": Point(106.829221, 11.383236),
    "suoi tre": Point(107.233885, 10.956009),
    "tan phu": Point(107.428572, 11.274631),
}

SearchFunction = Callable[[str, tuple[float, float, float, float]], list[dict]]


def is_blank(value: object) -> bool:
    return value is None or (isinstance(value, float) and pd.isna(value)) or str(value).strip() == ""


def load_manual_companies(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=COMPANY_COLUMNS)
    table = pd.read_csv(path, dtype=str, keep_default_na=False)
    missing = [column for column in REQUIRED_COLUMNS if column not in table.columns]
    if missing:
        raise ValueError(f"{path.name} lacks columns: {missing}")
    if "location_precision" not in table.columns:
        table["location_precision"] = ""
    table = table[(table["name"].str.strip() != "") & (table["source_url"].str.strip() != "")]
    return table[COMPANY_COLUMNS].reset_index(drop=True)


def locate_company(
    row: dict, province: BaseGeometry, park_points: dict[str, Point], search: SearchFunction
) -> tuple[float, float, str] | None:
    if not is_blank(row.get("latitude")) and not is_blank(row.get("longitude")):
        lat, lon = float(row["latitude"]), float(row["longitude"])
        precision = str(row.get("location_precision") or "exact")
        if precision not in PRECISIONS:
            raise ValueError(f"location_precision must be one of {sorted(PRECISIONS)}: {precision}")
        return (lat, lon, precision) if province.covers(Point(lon, lat)) else None
    if not is_blank(row.get("address")):
        for result in search(str(row["address"]), province.bounds):
            lat, lon = float(result["lat"]), float(result["lon"])
            if province.covers(Point(lon, lat)):
                return lat, lon, "address"
    park = park_points.get(normalise_park_name(str(row.get("park_name") or "")))
    if park is not None and province.covers(park):
        return park.y, park.x, "park"
    return None


def snap_to_osm(manual: gpd.GeoDataFrame, osm: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    if manual.empty or osm.empty:
        return manual
    by_name: dict[str, int] = {}
    for index, name in osm["name"].map(fold).items():
        by_name.setdefault(name, index)
    snapped = manual.copy().reset_index(drop=True)
    for index in snapped.index[snapped["location_precision"] == "park"]:
        match = by_name.get(fold(snapped.at[index, "name"]))
        if match is None:
            continue
        snapped.at[index, "geometry"] = osm.at[match, "geometry"]
        snapped.at[index, "location_precision"] = "exact"
        snapped.at[index, "osm_id"] = osm.at[match, "osm_id"]
        snapped.at[index, "osm_type"] = osm.at[match, "osm_type"]
    return snapped


def merge_companies(manual: gpd.GeoDataFrame, osm: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    if manual.empty:
        return osm.reset_index(drop=True)
    if osm.empty:
        return manual.reset_index(drop=True)
    manual = manual.copy().reset_index(drop=True)
    osm = osm.copy().reset_index(drop=True)
    manual_metric = manual.to_crs(METRIC_CRS)
    osm_metric = osm.to_crs(METRIC_CRS)
    manual_keys = manual["name"].map(fold)
    osm_keys = osm["name"].map(fold)
    matched: set[int] = set()
    for index in range(len(manual)):
        close = osm_metric.geometry.distance(manual_metric.geometry.iloc[index]) <= MATCH_DISTANCE_M
        candidates = osm.index[close & (osm_keys == manual_keys.iloc[index])]
        if len(candidates):
            matched.add(candidates[0])
            manual.loc[index, "osm_id"] = osm.loc[candidates[0], "osm_id"]
            if "osm_type" in osm.columns:
                manual.loc[index, "osm_type"] = osm.loc[candidates[0], "osm_type"]
    combined = pd.concat([manual, osm.drop(index=list(matched))], ignore_index=True)
    return gpd.GeoDataFrame(combined, geometry="geometry", crs="EPSG:4326")


MANUAL_SOURCE = {
    "source_name": "Enterprise lists of the Dong Nai industrial zone authority, entered by hand",
    "publisher": "Ban Quản lý các Khu công nghiệp, Khu kinh tế thành phố Đồng Nai",
    "source_url": "https://dnieza.dongnai.gov.vn",
    "data_description": "Companies operating in industrial parks of Đồng Nai with name, industry, address and park; the page of each row is stored in the row",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": None,
    "file_format": "HTML pages (transcribed to CSV)",
    "data_status": "official",
    "notes": "Coordinates come from the typed values, from Nominatim (ODbL) for the address, or from the park point; location_precision says which",
}
OSM_SOURCE = {
    "source_name": "OpenStreetMap Vietnam extract (Geofabrik), companies",
    "publisher": "OpenStreetMap contributors via Geofabrik",
    "source_url": "https://download.geofabrik.de/asia/vietnam-latest.osm.pbf",
    "data_description": "Named features tagged office=company, it, logistics or industrial, man_made=works, craft, building=industrial or landuse=industrial outside industrial park polygons",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": "ODbL 1.0",
    "file_format": "OSM PBF (filtered to GeoPackage)",
    "data_status": "derived",
    "notes": "Community-mapped; not a complete company register. Polygons are reduced to a representative point",
}


DIRECTORY_SOURCE = {
    "source_name": "Dong Nai company directory (yellowpages.vn), coordinates entered by the project team",
    "publisher": "yellowpages.vn listings, compiled by the project team",
    "source_url": "https://www.yellowpages.vn",
    "data_description": "Companies of Đồng Nai with name, address, tax code (when listed) and industry group; the listing page of each row is stored in the row",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": None,
    "file_format": "JSON (hand-added coords)",
    "data_status": "derived",
    "notes": "Industry is the group of the listing, matched to the platform industry list. Coordinates were typed by the team and are not verified; the licence of the directory has not been checked. A company listed under two groups appears twice",
}


def directory_rows(path: Path, province: BaseGeometry) -> tuple[list[dict], list[str]]:
    if not path.exists():
        return [], [f"{path.name} missing"]
    data = json.loads(path.read_text(encoding="utf-8"))
    codes = {label: code for code, label in INDUSTRIES}
    collected = date.fromisoformat(data["ngay_thu_thap"])
    rows, skipped = [], []
    for group in data["nhom"]:
        code = codes.get(group["nganh"])
        if code is None:
            skipped.append(f"group {group['nganh']}: not an industry of the platform, {len(group['co_so'])} rows skipped")
            continue
        for item in group["co_so"]:
            lat, lng = item.get("lat"), item.get("lng")
            if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)) or not province.covers(Point(lng, lat)):
                skipped.append(f"{item['ten']}: coordinates missing or outside the province")
                continue
            rows.append(
                {
                    "name": " ".join(item["ten"].split()),
                    "industry": group["nganh"],
                    "industry_code": code,
                    "address": " ".join(item["dia_chi"].replace(",", ", ").split()) or None,
                    "tax_code": item.get("ma_so_thue") or None,
                    "source_url": item["nguon"],
                    "access_date": collected,
                    "geometry": from_shape(Point(lng, lat), srid=4326),
                }
            )
    return rows, skipped


def park_lookup(session: Session, province_code: str) -> tuple[dict[str, Point], dict[str, str]]:
    rows = session.execute(
        text("SELECT park_code, name, ST_X(location) AS lng, ST_Y(location) AS lat FROM industrial_parks WHERE province_code = :province"),
        {"province": province_code},
    ).all()
    points = {normalise_park_name(row.name): Point(row.lng, row.lat) for row in rows}
    codes = {normalise_park_name(row.name): row.park_code for row in rows}
    return points, codes


def no_search(query: str, bounds: tuple[float, float, float, float]) -> list[dict]:
    return []


def geocode_manual(session: Session, path: Path = COMPANIES_PATH, searcher: SearchFunction = nominatim_search) -> tuple[int, list[str]]:
    table = load_manual_companies(path)
    if table.empty:
        return 0, [f"{path.name} missing or empty"]
    province = province_polygon(get_settings().focus_province)
    park_points, _ = park_lookup(session, get_settings().focus_province)
    skipped = []
    filled = 0
    for index, row in table.iterrows():
        if row["latitude"] != "" and row["longitude"] != "":
            continue
        located = locate_company(row.to_dict(), province, park_points, searcher)
        if located is None:
            skipped.append(f"{row['name']}: no location inside the province")
            continue
        table.loc[index, ["latitude", "longitude", "location_precision"]] = [f"{located[0]:.6f}", f"{located[1]:.6f}", located[2]]
        filled += 1
    table.to_csv(path, index=False, encoding="utf-8")
    return filled, skipped


def manual_frame(session: Session, path: Path) -> tuple[gpd.GeoDataFrame, list[str]]:
    table = load_manual_companies(path)
    province = province_polygon(get_settings().focus_province)
    park_points, park_codes = park_lookup(session, get_settings().focus_province)
    park_points = {**COMPANY_PARK_POINTS, **park_points}
    rows, skipped = [], []
    for row in table.to_dict("records"):
        located = locate_company(row, province, park_points, no_search)
        if located is None:
            skipped.append(f"{row['name']}: no location inside the province")
            continue
        rows.append(
            {
                "name": row["name"],
                "industry": row["industry"] or None,
                "industry_code": classify_industry(row["industry"]),
                "address": row["address"] or None,
                "park_code": park_codes.get(normalise_park_name(row["park_name"])) if row["park_name"] else None,
                "origin": "manual",
                "osm_type": None,
                "osm_id": None,
                "location_precision": located[2],
                "source_url": row["source_url"],
                "access_date": date.fromisoformat(row["access_date"]) if row["access_date"] else None,
                "geometry": Point(located[1], located[0]),
            }
        )
    if not rows:
        return gpd.GeoDataFrame({"geometry": []}, geometry="geometry", crs="EPSG:4326"), skipped
    return gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326"), skipped


def load_companies(session: Session, manual_path: Path = COMPANIES_PATH, layers_path: Path = OSM_LAYERS_PATH) -> int:
    from app.etl.import_data import upsert_source

    has_osm = layers_path.exists() and "companies" in {name for name, _ in pyogrio.list_layers(layers_path)}
    if not has_osm:
        print(f"WARNING input: companies layer missing in {layers_path.name}; run python -m app.etl osmlayers. Existing companies kept")
        return 0
    osm = pyogrio.read_dataframe(layers_path, layer="companies")
    manual, skipped = manual_frame(session, manual_path)
    for message in skipped:
        print(f"WARNING companies: {message}")
    merged = merge_companies(snap_to_osm(manual, osm), osm)
    collected = date.fromtimestamp(OSM_PBF_PATH.stat().st_mtime)
    osm_source = upsert_source(session, {**OSM_SOURCE, "collection_date": collected})
    manual_source = upsert_source(session, {**MANUAL_SOURCE, "collection_date": date.today()})
    session.execute(text("DELETE FROM companies WHERE edited_at IS NULL AND origin <> 'admin'"))
    kept_osm = {int(row.osm_id) for row in session.execute(text("SELECT osm_id FROM companies WHERE osm_id IS NOT NULL"))}
    kept_names = {(fold(row.name), row.park_code or "") for row in session.execute(text("SELECT name, park_code FROM companies WHERE origin = 'manual'"))}
    rows = []
    for row in merged.itertuples():
        is_manual = row.origin == "manual"
        osm_id = None if pd.isna(row.osm_id) else int(row.osm_id)
        park_code = getattr(row, "park_code", None) if isinstance(getattr(row, "park_code", None), str) else None
        if osm_id in kept_osm or (is_manual and (fold(row.name), park_code or "") in kept_names):
            continue
        industry_code = row.industry_code if isinstance(getattr(row, "industry_code", None), str) else classify_industry(row.name)
        rows.append(
            {
                "name": row.name,
                "industry": row.industry if isinstance(row.industry, str) else None,
                "industry_code": industry_code,
                "location_type": "operating_site" if is_manual else "unknown",
                "address": getattr(row, "address", None) if isinstance(getattr(row, "address", None), str) else None,
                "park_code": park_code,
                "origin": row.origin,
                "osm_type": row.osm_type if isinstance(row.osm_type, str) else None,
                "osm_id": osm_id,
                "location_precision": row.location_precision,
                "geometry": from_shape(row.geometry, srid=4326),
                "source_url": row.source_url if is_manual else OSM_SOURCE["source_url"],
                "access_date": row.access_date if is_manual and not pd.isna(row.access_date) else collected,
                "source_id": manual_source if is_manual else osm_source,
            }
        )
    for start in range(0, len(rows), 2000):
        session.execute(insert(Company), rows[start : start + 2000])
    directory, directory_skipped = directory_rows(DIRECTORY_COMPANIES_PATH, province_polygon(get_settings().focus_province))
    for message in directory_skipped:
        print(f"WARNING companies: {message}")
    if directory:
        directory_source = upsert_source(session, {**DIRECTORY_SOURCE, "collection_date": directory[0]["access_date"]})
        session.execute(
            insert(Company),
            [
                {**row, "location_type": "unknown", "origin": "manual", "location_precision": "exact", "source_id": directory_source}
                for row in directory
            ],
        )
    session.execute(
        text(
            "UPDATE companies k SET commune_code = c.commune_code FROM communes c "
            "WHERE c.province_code = :province AND ST_Contains(c.geometry, k.geometry)"
        ),
        {"province": get_settings().focus_province},
    )
    session.execute(
        text(
            "UPDATE companies k SET commune_code = (SELECT c.commune_code FROM communes c WHERE c.province_code = :province "
            "AND ST_DWithin(c.geometry::geography, k.geometry::geography, :metres) ORDER BY c.geometry::geography <-> k.geometry::geography LIMIT 1) "
            "WHERE k.commune_code IS NULL"
        ),
        {"province": get_settings().focus_province, "metres": SNAP_TO_COMMUNE_M},
    )
    return session.execute(text("SELECT count(*) FROM companies")).scalar_one()
