import io
import re
import tempfile
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path

import geopandas as gpd
import pandas as pd
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.etl.industry import classify_industry
from app.etl.osm_parks import fold
from app.models import EtlRun
from app.schemas.platform import ImportIssue, ImportReport
from app.taxonomy import INDUSTRY_CODES, POI_GROUP_CODES

MAX_BYTES = 20 * 1024 * 1024
MAX_ISSUES = 200
SAMPLE_ROWS = 5
LOCATION_TYPES = ("headquarters", "operating_site", "unknown")
SUFFIXES = (".csv", ".geojson", ".json", ".gpkg", ".zip")
COLUMN_ALIASES = {"latitude": "lat", "longitude": "lng", "lon": "lng", "long": "lng", "ten": "name", "name_vi": "name"}
REQUIRED = {"pois": ["name", "category", "lat", "lng"], "companies": ["name", "lat", "lng"], "population": ["commune_code", "population"]}
SOURCE_NAMES = {
    "pois": "Administrator upload - points of interest",
    "companies": "Administrator upload - companies",
    "population": "Administrator upload - commune population",
}

LOCATE_SQL = text(
    "SELECT t.ord::int AS ord, ST_Within(p.pt, (SELECT geometry FROM provinces WHERE province_code = :province)) AS inside, "
    "(SELECT c.commune_code FROM communes c WHERE ST_Contains(c.geometry, p.pt) LIMIT 1) AS commune_code "
    "FROM unnest(CAST(:lngs AS float8[]), CAST(:lats AS float8[])) WITH ORDINALITY AS t(lng, lat, ord) "
    "CROSS JOIN LATERAL (SELECT ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326) AS pt) p"
)
DUPLICATE_SQL = {
    "pois": (
        "SELECT t.ord::int AS ord FROM unnest(CAST(:names AS text[]), CAST(:lngs AS float8[]), CAST(:lats AS float8[])) WITH ORDINALITY AS t(name, lng, lat, ord) "
        "WHERE EXISTS (SELECT 1 FROM pois x WHERE lower(unaccent(x.name)) = lower(unaccent(t.name)) "
        "AND ST_DWithin(x.geometry::geography, ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326)::geography, 50))"
    ),
    "companies": (
        "SELECT t.ord::int AS ord FROM unnest(CAST(:names AS text[]), CAST(:lngs AS float8[]), CAST(:lats AS float8[])) WITH ORDINALITY AS t(name, lng, lat, ord) "
        "WHERE EXISTS (SELECT 1 FROM companies x WHERE lower(unaccent(x.name)) = lower(unaccent(t.name)) "
        "AND ST_DWithin(x.geometry::geography, ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326)::geography, 50))"
    ),
}
COMMUNE_CODES_SQL = text("SELECT commune_code FROM communes WHERE province_code = :province")
SOURCE_SQL = text(
    "INSERT INTO data_sources (source_name, publisher, source_url, data_description, statistical_year, administrative_version, file_format, "
    "collection_date, data_status, confidence_level, notes) VALUES (:name, 'Administrator upload', :url, :description, :year, '2025-07-01', 'upload', "
    ":today, 'derived', 'D', 'Rows entered through the data management page; not independently verified.') "
    "ON CONFLICT ON CONSTRAINT uq_data_sources_name_year DO UPDATE SET collection_date = EXCLUDED.collection_date, source_url = EXCLUDED.source_url "
    "RETURNING id"
)


class UploadError(ValueError):
    pass


def read_frame(content: bytes, file_name: str) -> pd.DataFrame:
    suffix = Path(file_name).suffix.lower()
    if suffix not in SUFFIXES:
        raise UploadError(f"Unsupported file type {suffix or '(none)'}; use CSV, GeoJSON, GeoPackage or a zipped Shapefile")
    if len(content) > MAX_BYTES:
        raise UploadError("The file is larger than 20 MB")
    if suffix == ".csv":
        try:
            frame = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False, encoding="utf-8-sig")
        except (pd.errors.ParserError, UnicodeDecodeError, pd.errors.EmptyDataError) as error:
            raise UploadError(f"The CSV cannot be read: {error}") from error
        frame.columns = [COLUMN_ALIASES.get(str(name).strip().lower(), str(name).strip().lower()) for name in frame.columns]
        return frame
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / f"upload{suffix}"
        target.write_bytes(content)
        try:
            if suffix == ".zip":
                if not zipfile.is_zipfile(target):
                    raise UploadError("The archive is not a valid zip file")
                with zipfile.ZipFile(target) as archive:
                    for member in archive.namelist():
                        if member.startswith("/") or ".." in Path(member).parts:
                            raise UploadError("The archive contains an unsafe path")
                    archive.extractall(folder)
                shapes = list(Path(folder).rglob("*.shp"))
                if not shapes:
                    raise UploadError("The archive contains no .shp file")
                geo = gpd.read_file(shapes[0])
            else:
                geo = gpd.read_file(target)
        except UploadError:
            raise
        except Exception as error:
            raise UploadError(f"The spatial file cannot be read: {error}") from error
    if geo.crs is not None and geo.crs.to_epsg() != 4326:
        geo = geo.to_crs(4326)
    frame = pd.DataFrame(geo.drop(columns="geometry"))
    frame.columns = [COLUMN_ALIASES.get(str(name).strip().lower(), str(name).strip().lower()) for name in frame.columns]
    points = geo.geometry
    non_points = int((~points.geom_type.eq("Point") & points.notna()).sum())
    if non_points:
        raise UploadError(f"{non_points} features are not points")
    frame["lng"] = points.x.astype(object).where(points.notna(), None)
    frame["lat"] = points.y.astype(object).where(points.notna(), None)
    return frame.astype(object).where(frame.notna(), "")


def clean(value: object) -> str:
    return "" if value is None or (isinstance(value, float) and pd.isna(value)) else str(value).strip()


def to_float(value: object) -> float | None:
    try:
        return float(clean(value).replace(",", "."))
    except ValueError:
        return None


def validate(db: Session, dataset: str, frame: pd.DataFrame) -> tuple[list[ImportIssue], set[int], list[dict]]:
    issues: list[ImportIssue] = []
    missing = [column for column in REQUIRED[dataset] if column not in frame.columns]
    if missing:
        return [ImportIssue(row=None, field=", ".join(missing), message=f"Missing required columns: {', '.join(missing)}")], set(), []
    bad: set[int] = set()
    records: list[dict] = []

    def fail(index: int, field: str | None, message: str) -> None:
        bad.add(index)
        issues.append(ImportIssue(row=index + 2, field=field, message=message))

    if dataset == "population":
        valid_codes = {row.commune_code for row in db.execute(COMMUNE_CODES_SQL, {"province": get_settings().focus_province})}
        seen: set[str] = set()
        for index, row in frame.iterrows():
            code, value = clean(row["commune_code"]), to_float(row["population"])
            year = clean(row.get("year", "")) or str(date.today().year)
            if code not in valid_codes:
                fail(index, "commune_code", f"Unknown commune code {code or '(empty)'}")
            elif code in seen:
                fail(index, "commune_code", f"Commune {code} appears twice")
            elif value is None or value <= 0 or value != int(value):
                fail(index, "population", "Population must be a positive whole number")
            elif not re.fullmatch(r"\d{4}", year):
                fail(index, "year", "Year must have four digits")
            else:
                seen.add(code)
                records.append({"index": index, "commune_code": code, "population": int(value), "year": int(year)})
        return issues[:MAX_ISSUES], bad, records

    names, lngs, lats, indices = [], [], [], []
    seen_keys: set[tuple[str, float, float]] = set()
    for index, row in frame.iterrows():
        name, lat, lng = clean(row["name"]), to_float(row["lat"]), to_float(row["lng"])
        if not name:
            fail(index, "name", "Name is required")
            continue
        if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180):
            fail(index, "lat/lng", "Coordinates are missing or out of range")
            continue
        record = {"index": index, "name": name, "lat": lat, "lng": lng}
        if dataset == "pois":
            category = clean(row["category"])
            if category not in POI_GROUP_CODES:
                fail(index, "category", f"Unknown category {category or '(empty)'}")
                continue
            record.update(category=category, subtype=clean(row.get("subtype", "")) or category, park_code=clean(row.get("park_code", "")) or None)
        else:
            industry_text = clean(row.get("industry", ""))
            code = clean(row.get("industry_code", "")) or classify_industry(industry_text or name)
            location_type = clean(row.get("location_type", "")) or "unknown"
            if code not in INDUSTRY_CODES:
                fail(index, "industry_code", f"Unknown industry code {code}")
                continue
            if location_type not in LOCATION_TYPES:
                fail(index, "location_type", f"Unknown location type {location_type}")
                continue
            record.update(
                industry=industry_text or None,
                industry_code=code,
                address=clean(row.get("address", "")) or None,
                tax_code=clean(row.get("tax_code", "")) or None,
                location_type=location_type,
            )
        key = (fold(name), round(lat, 4), round(lng, 4))
        if key in seen_keys:
            fail(index, "name", "Duplicate of an earlier row in the file")
            continue
        seen_keys.add(key)
        records.append(record)
        names.append(name)
        lngs.append(lng)
        lats.append(lat)
        indices.append(index)
    if records:
        province = get_settings().focus_province
        position = {order + 1: index for order, index in enumerate(indices)}
        locations = {position[row.ord]: row for row in db.execute(LOCATE_SQL, {"lngs": lngs, "lats": lats, "province": province})}
        for record in list(records):
            location = locations[record["index"]]
            if not location.inside:
                fail(record["index"], "lat/lng", "The point lies outside Dong Nai province")
            else:
                record["commune_code"] = location.commune_code
        existing = {position[row.ord] for row in db.execute(text(DUPLICATE_SQL[dataset]), {"names": names, "lngs": lngs, "lats": lats})}
        for index in existing:
            if index not in bad:
                fail(index, "name", "A record with the same name exists within 50 m")
    records = [record for record in records if record["index"] not in bad]
    return issues[:MAX_ISSUES], bad, records


def write_records(db: Session, dataset: str, records: list[dict], file_name: str) -> None:
    today = date.today()
    source_id = db.execute(
        SOURCE_SQL,
        {"name": SOURCE_NAMES[dataset], "url": f"upload://{file_name}", "description": f"Rows uploaded by an administrator from {file_name}", "year": today.year, "today": today},
    ).scalar_one()
    now = datetime.now(timezone.utc)
    if dataset == "population":
        db.execute(
            text(
                "UPDATE communes SET population = :population, population_year = :year, population_source_id = :source, confidence_level = 'D', updated_at = now() "
                "WHERE commune_code = :commune_code"
            ),
            [{**record, "source": source_id} for record in records],
        )
        return
    point = "ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)"
    if dataset == "pois":
        statement = text(
            f"INSERT INTO pois (name, category, subtype, commune_code, park_code, geometry, source_id, confidence_level, edited_at) "
            f"VALUES (:name, :category, :subtype, :commune_code, :park_code, {point}, :source, 'D', :now)"
        )
    else:
        statement = text(
            f"INSERT INTO companies (name, industry, industry_code, address, tax_code, location_type, commune_code, origin, location_precision, geometry, "
            f"source_url, access_date, source_id, confidence_level, edited_at) VALUES (:name, :industry, :industry_code, :address, :tax_code, :location_type, "
            f":commune_code, 'admin', 'exact', {point}, :url, :today, :source, 'D', :now)"
        )
    db.execute(statement, [{**record, "source": source_id, "now": now, "today": today, "url": f"upload://{file_name}"} for record in records])


def run_import(db: Session, dataset: str, mode: str, file_name: str, content: bytes, user_email: str) -> ImportReport:
    started = datetime.now(timezone.utc)
    frame = read_frame(content, file_name)
    if frame.empty:
        raise UploadError("The file has no rows")
    issues, bad, records = validate(db, dataset, frame)
    total, failed = len(frame), len(bad) if bad else (len(frame) if issues and issues[0].row is None else 0)
    ok = total - failed
    committed = False
    if mode == "commit":
        if failed == 0 and records:
            write_records(db, dataset, records, file_name)
            committed = True
        db.add(
            EtlRun(
                step="upload",
                dataset=dataset,
                started_at=started,
                finished_at=datetime.now(timezone.utc),
                status="success" if committed else "failed",
                rows=ok if committed else 0,
                rows_ok=ok if committed else 0,
                rows_failed=failed,
                file_name=file_name,
                user_email=user_email,
                message=None if committed else f"{failed} rows failed validation; nothing was written",
            )
        )
        db.commit()
    sample = [{key: value for key, value in record.items() if key != "index"} for record in records[:SAMPLE_ROWS]]
    return ImportReport(
        dataset=dataset,
        mode=mode,
        file_name=file_name,
        rows_total=total,
        rows_ok=ok,
        rows_failed=failed,
        errors=issues,
        committed=committed,
        sample=sample,
    )
