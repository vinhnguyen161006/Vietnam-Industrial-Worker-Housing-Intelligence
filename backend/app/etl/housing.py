from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.etl.import_data import located, log_etl_run, point, upsert_csv_sources, upsert_quality, upsert_rows, upsert_source
from app.etl.parks import SOURCE_COLUMNS, check_common, check_coordinates, optional_number, read_table, require
from app.etl.paths import HOUSING_PATH, HOUSING_STOCK_PATH, RENT_PATH, ROAD_CALIBRATION_PATH, WORKERS_PATH
from app.etl.quality import quality_row
from app.etl.road_calibration import load_road_calibration
from app.models import HousingProject, HousingStock, ProvinceWorker, RentalPrice, RoadCalibration
from app.models.housing_stock import HOUSING_STOCK_CATEGORIES

HOUSING_COLUMNS = [
    "project_code",
    "province_code",
    "name",
    "units",
    "status",
    "rent_vnd_month",
    "latitude",
    "longitude",
    "row_notes",
    *SOURCE_COLUMNS,
]
RENT_COLUMNS = ["province_code", "unit_type", "min_vnd", "max_vnd", "effective_date", *SOURCE_COLUMNS]
WORKER_COLUMNS = ["province_code", "workers", "out_of_province_share", *SOURCE_COLUMNS]
STOCK_COLUMNS = ["province_code", "category", "value", "unit", *SOURCE_COLUMNS]
SHARE_CATEGORIES = {"own_home_share"}
HOUSING_STATUSES = {"planned", "under_construction", "operating"}
ACCESS_RADIUS_M = 120000

ROAD_SOURCE = {
    "source_name": "WeMap route API (car profile, GraphHopper routing on OpenStreetMap data)",
    "publisher": "WeMap (apis.wemap.asia); map data from OpenStreetMap contributors",
    "source_url": "https://apis.wemap.asia/v2/route-api/route",
    "data_description": "Road distance from each commune's representative point to its nearest industrial park; k is the median of road distance divided by straight-line distance",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": "WeMap API terms of use; OpenStreetMap data under ODbL",
    "file_format": "JSON API, CSV",
    "data_status": "derived",
    "notes": "Measured by VIWHI from road routes. Ratios outside 1 to 3 are excluded. Feeds the tortuosity factor k only; the k slider overrides it.",
}

BUILD_COMMUNE_ACCESS_SQL = text(
    "INSERT INTO commune_access (commune_code, park_code, metres) "
    "SELECT c.commune_code, p.park_code, round(ST_Distance(c.label::geography, p.location::geography)::numeric, 1) "
    "FROM (SELECT commune_code, province_code, ST_PointOnSurface(geometry) AS label FROM communes) c "
    "JOIN industrial_parks p ON p.province_code = c.province_code "
    "WHERE ST_DWithin(c.label::geography, p.location::geography, :radius)"
)
HOUSING_PROVINCE_SQL = text(
    "SELECT count(*) FILTER (WHERE NOT ST_Within(h.location, v.geometry)) AS outside "
    "FROM housing_projects h JOIN provinces v ON v.province_code = h.province_code WHERE h.province_code = :province"
)


def load_housing(path: Path = HOUSING_PATH, known_provinces: set[str] | None = None) -> pd.DataFrame:
    frame = read_table(path, HOUSING_COLUMNS)
    if frame.empty:
        return frame
    check_common(frame, path, ["project_code"], known_provinces or set(frame["province_code"]))
    require(frame["status"].isin(HOUSING_STATUSES).all(), path, "status must be planned, under_construction or operating")
    units = pd.to_numeric(frame["units"])
    require((units > 0).all() and (units % 1 == 0).all(), path, "units must be a positive integer")
    rent = optional_number(frame["rent_vnd_month"])
    require((rent.dropna() > 0).all(), path, "rent_vnd_month must be positive")
    check_coordinates(frame, path)
    frame["units"] = units.astype(int)
    frame["rent_vnd_month"] = rent
    frame["latitude"] = optional_number(frame["latitude"])
    frame["longitude"] = optional_number(frame["longitude"])
    frame["reference_year"] = frame["reference_year"].astype(int)
    return frame


def load_rental_prices(path: Path = RENT_PATH, known_provinces: set[str] | None = None) -> pd.DataFrame:
    frame = read_table(path, RENT_COLUMNS)
    if frame.empty:
        return frame
    check_common(frame, path, ["province_code", "unit_type", "effective_date", "source_name"], known_provinces or set(frame["province_code"]))
    minimum = pd.to_numeric(frame["min_vnd"])
    maximum = pd.to_numeric(frame["max_vnd"])
    require((minimum > 0).all() and (maximum >= minimum).all(), path, "min_vnd must be positive and not above max_vnd")
    pd.to_datetime(frame["effective_date"], format="%Y-%m-%d")
    frame["min_vnd"] = minimum.astype(int)
    frame["max_vnd"] = maximum.astype(int)
    frame["reference_year"] = frame["reference_year"].astype(int)
    return frame


def load_worker_totals(path: Path = WORKERS_PATH, known_provinces: set[str] | None = None) -> pd.DataFrame:
    frame = read_table(path, WORKER_COLUMNS)
    if frame.empty:
        return frame
    check_common(frame, path, ["province_code", "reference_year", "source_name"], known_provinces or set(frame["province_code"]))
    workers = pd.to_numeric(frame["workers"])
    require((workers > 0).all() and (workers % 1 == 0).all(), path, "workers must be a positive integer")
    share = optional_number(frame["out_of_province_share"])
    require(share.dropna().between(0, 1).all(), path, "out_of_province_share must be between 0 and 1")
    frame["workers"] = workers.astype(int)
    frame["out_of_province_share"] = share
    frame["reference_year"] = frame["reference_year"].astype(int)
    return frame


def load_housing_stock(path: Path = HOUSING_STOCK_PATH, known_provinces: set[str] | None = None) -> pd.DataFrame:
    frame = read_table(path, STOCK_COLUMNS)
    if frame.empty:
        return frame
    check_common(frame, path, ["province_code", "category", "reference_year", "source_name"], known_provinces or set(frame["province_code"]))
    require(frame["category"].isin(HOUSING_STOCK_CATEGORIES).all(), path, "category must be one of " + ", ".join(HOUSING_STOCK_CATEGORIES))
    value = pd.to_numeric(frame["value"])
    require((value >= 0).all(), path, "value must not be negative")
    shares = frame["category"].isin(SHARE_CATEGORIES)
    require((value[shares] <= 1).all(), path, "share values must be between 0 and 1")
    require((value[~shares] % 1 == 0).all(), path, "count values must be integers")
    require(frame["unit"].str.strip().ne("").all(), path, "unit is required")
    frame["value"] = value
    frame["reference_year"] = frame["reference_year"].astype(int)
    return frame


def only_province(frame: pd.DataFrame, province: str) -> pd.DataFrame:
    if frame.empty:
        return frame
    return frame[frame["province_code"] == province].reset_index(drop=True)


def upsert_housing(session: Session, housing: pd.DataFrame) -> int:
    rows = [
        {
            "project_code": row.project_code,
            "province_code": row.province_code,
            "name": row.name,
            "units": int(row.units),
            "status": row.status,
            "rent_vnd_month": None if pd.isna(row.rent_vnd_month) else int(row.rent_vnd_month),
            "location": point(row),
            "notes": row.row_notes or None,
            "source_id": int(row.source_id),
        }
        for row in located(housing).itertuples()
    ]
    upsert_rows(
        session,
        HousingProject,
        rows,
        {"index_elements": [HousingProject.project_code]},
        ["province_code", "name", "units", "status", "rent_vnd_month", "location", "notes", "source_id"],
    )
    session.execute(
        text(
            "UPDATE housing_projects h SET commune_code = ("
            "SELECT c.commune_code FROM communes c WHERE ST_Contains(c.geometry, h.location) LIMIT 1)"
        )
    )
    return len(rows)


def upsert_rental_prices(session: Session, rent: pd.DataFrame) -> int:
    rows = [
        {
            "province_code": row.province_code,
            "unit_type": row.unit_type,
            "min_vnd": int(row.min_vnd),
            "max_vnd": int(row.max_vnd),
            "effective_date": date.fromisoformat(row.effective_date),
            "source_id": int(row.source_id),
        }
        for row in rent.itertuples()
    ]
    upsert_rows(session, RentalPrice, rows, {"constraint": "uq_rental_prices_key"}, ["min_vnd", "max_vnd"])
    return len(rows)


def upsert_worker_totals(session: Session, workers: pd.DataFrame) -> int:
    rows = [
        {
            "province_code": row.province_code,
            "year": int(row.reference_year),
            "workers": int(row.workers),
            "out_of_province_share": None if pd.isna(row.out_of_province_share) else float(row.out_of_province_share),
            "source_id": int(row.source_id),
        }
        for row in workers.itertuples()
    ]
    upsert_rows(session, ProvinceWorker, rows, {"constraint": "uq_province_workers_key"}, ["workers", "out_of_province_share"])
    return len(rows)


def upsert_housing_stock(session: Session, stock: pd.DataFrame) -> int:
    rows = [
        {
            "province_code": row.province_code,
            "category": row.category,
            "year": int(row.reference_year),
            "value": float(row.value),
            "unit": row.unit,
            "source_id": int(row.source_id),
        }
        for row in stock.itertuples()
    ]
    upsert_rows(session, HousingStock, rows, {"constraint": "uq_housing_stock_key"}, ["value", "unit"])
    return len(rows)


def upsert_road_calibration(session: Session, calibration: pd.DataFrame, source_id: int) -> int:
    rows = [
        {
            "province_code": row.province_code,
            "k_median": float(row.k_median),
            "k_p25": float(row.k_p25),
            "k_p75": float(row.k_p75),
            "sample_size": int(row.sample_size),
            "source_id": source_id,
        }
        for row in calibration.itertuples()
    ]
    upsert_rows(
        session,
        RoadCalibration,
        rows,
        {"constraint": "pk_road_calibration"},
        ["k_median", "k_p25", "k_p75", "sample_size", "source_id"],
    )
    return len(rows)


def build_commune_access(session: Session) -> int:
    session.execute(text("DELETE FROM commune_access"))
    return session.execute(BUILD_COMMUNE_ACCESS_SQL, {"radius": ACCESS_RADIUS_M}).rowcount


def housing_quality_rows(session: Session, housing: pd.DataFrame, province: str, run_at: datetime) -> list[dict]:
    scope = f"province:{province}"
    missing = 0 if housing.empty else int(housing["latitude"].isna().sum())
    outside = int(session.execute(HOUSING_PROVINCE_SQL, {"province": province}).scalar() or 0)
    return [
        quality_row("housing_missing_location", scope, "pass" if missing == 0 else "warn", missing, 0, None, "housing projects in the input file without coordinates are skipped at import", run_at),
        quality_row("housing_inside_province", scope, "pass" if outside == 0 else "fail", outside, 0, None, "housing project points that fall outside the province polygon", run_at),
    ]


def load_extension(session: Session, province: str) -> dict[str, int]:
    housing = only_province(load_housing(HOUSING_PATH), province)
    rent = only_province(load_rental_prices(RENT_PATH), province)
    workers = only_province(load_worker_totals(WORKERS_PATH), province)
    stock = only_province(load_housing_stock(HOUSING_STOCK_PATH), province)
    roads = only_province(load_road_calibration(ROAD_CALIBRATION_PATH, {province}), province)
    counts: dict[str, int] = {}
    tables = {
        "housing_projects": (housing, upsert_housing),
        "rental_prices": (rent, upsert_rental_prices),
        "province_workers": (workers, upsert_worker_totals),
        "housing_stock": (stock, upsert_housing_stock),
    }
    for name, (table, writer) in tables.items():
        started = datetime.now(timezone.utc)
        if table.empty:
            counts[name] = 0
            log_etl_run(session, name, started, 0, "no input file or no rows", dataset=name)
            continue
        session.execute(text(f"DELETE FROM {name}"))
        counts[name] = writer(session, upsert_csv_sources(session, table))
        log_etl_run(session, name, started, counts[name], dataset=name)
    started = datetime.now(timezone.utc)
    counts["commune_access"] = build_commune_access(session)
    log_etl_run(session, "commune_access", started, counts["commune_access"], dataset="commune_access")
    started = datetime.now(timezone.utc)
    if roads.empty:
        counts["road_calibration"] = 0
        log_etl_run(session, "road_calibration", started, 0, "no input file or no rows; existing rows kept", dataset="road_calibration")
    else:
        session.execute(text("DELETE FROM road_calibration"))
        counts["road_calibration"] = upsert_road_calibration(session, roads, upsert_source(session, ROAD_SOURCE))
        log_etl_run(session, "road_calibration", started, counts["road_calibration"], dataset="road_calibration")
    upsert_quality(session, housing_quality_rows(session, housing, province, datetime.now(timezone.utc)))
    return counts


def run() -> None:
    from app.core.config import get_settings
    from app.database.session import SessionLocal

    with SessionLocal() as session:
        counts = load_extension(session, get_settings().focus_province)
        session.commit()
    print("imported " + ", ".join(f"{count} {name}" for name, count in counts.items()))
