from datetime import date

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.platform import DatasetItem, DatasetQuality, HistoryItem, LayerInfo, QualityMetric

DATASET_IDS = ("boundaries", "roads", "pois", "population", "companies", "parks", "housing")

DATASETS = {
    "boundaries": {
        "table": "communes",
        "source_column": "geometry_source_id",
        "count": "SELECT count(*) FROM communes WHERE province_code = :province",
        "required": "commune_name IS NOT NULL AND commune_code IS NOT NULL AND unit_type IS NOT NULL AND geometry IS NOT NULL",
        "valid": "ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry)",
        "covered": "province_code = :province",
        "optional": {},
    },
    "population": {
        "table": "communes",
        "source_column": "population_source_id",
        "count": "SELECT count(*) FROM communes WHERE province_code = :province AND population IS NOT NULL",
        "required": "population IS NOT NULL AND population_year IS NOT NULL",
        "valid": "population > 0",
        "covered": "population IS NOT NULL",
        "optional": {},
    },
    "roads": {
        "table": "roads",
        "source_column": "source_id",
        "count": "SELECT count(*) FROM roads",
        "required": "highway IS NOT NULL AND road_class IS NOT NULL AND geometry IS NOT NULL",
        "valid": "ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry) AND length_m > 0",
        "covered": "commune_code IS NOT NULL",
        "optional": {"name": "name IS NOT NULL", "ref": "ref IS NOT NULL"},
    },
    "pois": {
        "table": "pois",
        "source_column": "source_id",
        "count": "SELECT count(*) FROM pois",
        "required": "name IS NOT NULL AND category IS NOT NULL AND geometry IS NOT NULL",
        "valid": "ST_IsValid(geometry) AND ST_X(geometry) BETWEEN 100 AND 112 AND ST_Y(geometry) BETWEEN 8 AND 24",
        "covered": "ST_Within(geometry, (SELECT geometry FROM provinces WHERE province_code = :province))",
        "optional": {"commune_code": "commune_code IS NOT NULL"},
        "duplicates": True,
        "verified": True,
    },
    "companies": {
        "table": "companies",
        "source_column": "source_id",
        "count": "SELECT count(*) FROM companies",
        "required": "name IS NOT NULL AND industry_code IS NOT NULL AND geometry IS NOT NULL",
        "valid": "ST_IsValid(geometry) AND ST_X(geometry) BETWEEN 100 AND 112 AND ST_Y(geometry) BETWEEN 8 AND 24",
        "covered": "ST_Within(geometry, (SELECT geometry FROM provinces WHERE province_code = :province))",
        "optional": {"address": "address IS NOT NULL", "tax_code": "tax_code IS NOT NULL", "industry": "industry IS NOT NULL"},
        "duplicates": True,
        "verified": True,
    },
    "parks": {
        "table": "industrial_parks",
        "source_column": "source_id",
        "count": "SELECT count(*) FROM industrial_parks WHERE province_code = :province",
        "required": "park_code IS NOT NULL AND name IS NOT NULL AND location IS NOT NULL",
        "valid": "ST_IsValid(location) AND ST_X(location) BETWEEN 100 AND 112 AND ST_Y(location) BETWEEN 8 AND 24",
        "covered": "ST_Within(location, (SELECT geometry FROM provinces WHERE province_code = :province))",
        "optional": {"area_ha": "area_ha IS NOT NULL", "occupancy": "occupancy IS NOT NULL"},
    },
    "housing": {
        "table": "housing_projects",
        "source_column": "source_id",
        "extra_sources": ("rental_prices", "province_workers", "housing_stock"),
        "count": "SELECT count(*) FROM housing_projects WHERE province_code = :province",
        "required": "project_code IS NOT NULL AND name IS NOT NULL AND units > 0 AND location IS NOT NULL",
        "valid": "ST_IsValid(location) AND ST_X(location) BETWEEN 100 AND 112 AND ST_Y(location) BETWEEN 8 AND 24",
        "covered": "commune_code IS NOT NULL",
        "optional": {"rent_vnd_month": "rent_vnd_month IS NOT NULL"},
    },
}

HISTORY_STEPS = {"population": "boundaries", "housing": "housing_projects"}
PROVINCE_TABLES = {"communes", "industrial_parks", "housing_projects", "rental_prices", "province_workers", "housing_stock"}


def params() -> dict[str, str]:
    return {"province": get_settings().focus_province}


def metric(db: Session, key: str, table: str, numerator_sql: str, where: str) -> QualityMetric:
    row = db.execute(
        text(f"SELECT count(*) FILTER (WHERE {numerator_sql}) AS n, count(*) AS d FROM {table} WHERE {where}"), params()
    ).one()
    return QualityMetric(key=key, value=round(row.n / row.d, 4) if row.d else None, numerator=row.n, denominator=row.d)


def scope_where(dataset_id: str) -> str:
    return "province_code = :province" if DATASETS[dataset_id]["table"] in PROVINCE_TABLES else "TRUE"


def record_count(db: Session, dataset_id: str) -> int:
    return db.execute(text(DATASETS[dataset_id]["count"]), params()).scalar_one()


def source_rows(db: Session, dataset_id: str):
    spec = DATASETS[dataset_id]
    selects = [f"SELECT {spec['source_column']} FROM {spec['table']} WHERE {scope_where(dataset_id)}"]
    selects += [f"SELECT source_id FROM {table} WHERE province_code = :province" for table in spec.get("extra_sources", ())]
    return db.execute(
        text(
            f"SELECT DISTINCT s.id, s.source_name, s.source_url, s.statistical_year, s.collection_date FROM data_sources s "
            f"WHERE s.id IN ({' UNION '.join(selects)}) ORDER BY s.id"
        ),
        params(),
    ).all()


def last_updated(db: Session, dataset_id: str, sources) -> date | None:
    runs = db.execute(
        text("SELECT max(finished_at)::date FROM etl_runs WHERE status = 'success' AND (dataset = :d OR step = :s)"),
        {"d": dataset_id, "s": HISTORY_STEPS.get(dataset_id, dataset_id)},
    ).scalar_one()
    dates = [row.collection_date for row in sources] + ([runs] if runs else [])
    return max(dates) if dates else None


def dataset_item(db: Session, dataset_id: str) -> DatasetItem:
    spec = DATASETS[dataset_id]
    records = record_count(db, dataset_id)
    sources = source_rows(db, dataset_id)
    total = db.execute(text(f"SELECT count(*) FROM {spec['table']} WHERE {scope_where(dataset_id)}"), params()).scalar_one()
    covered = db.execute(text(f"SELECT count(*) FROM {spec['table']} WHERE {scope_where(dataset_id)} AND {spec['covered']}"), params()).scalar_one()
    return DatasetItem(
        id=dataset_id,
        records=records,
        sources=[row.source_name for row in sources],
        source_urls=[row.source_url for row in sources],
        year=max((row.statistical_year for row in sources), default=None),
        updated=last_updated(db, dataset_id, sources),
        coverage=round(covered / total, 4) if total else 0.0,
        status="ready" if records else "empty",
    )


def list_datasets(db: Session) -> list[DatasetItem]:
    return [dataset_item(db, dataset_id) for dataset_id in DATASET_IDS]


def list_layers(db: Session) -> list[LayerInfo]:
    return [LayerInfo(id=item.id, records=item.records, year=item.year, updated=item.updated) for item in list_datasets(db)]


DUPLICATES_SQL = (
    "SELECT count(DISTINCT b.id) FROM {table} a JOIN {table} b ON a.id < b.id "
    "AND lower(unaccent(a.name)) = lower(unaccent(b.name)) AND ST_DWithin(a.geometry::geography, b.geometry::geography, 50)"
)


def dataset_quality(db: Session, dataset_id: str) -> DatasetQuality:
    spec = DATASETS[dataset_id]
    table, where = spec["table"], scope_where(dataset_id)
    metrics = [
        metric(db, "completeness", table, spec["required"], where),
        metric(db, "coordinate_validity", table, spec["valid"], where),
        metric(db, "geographic_coverage", table, spec["covered"], where),
    ]
    total = metrics[0].denominator or 0
    if spec.get("duplicates"):
        duplicates = db.execute(text(DUPLICATES_SQL.format(table=table))).scalar_one()
        metrics.append(QualityMetric(key="duplicate_rate", value=round(duplicates / total, 4) if total else None, numerator=duplicates, denominator=total))
    else:
        metrics.append(QualityMetric(key="duplicate_rate", value=None, numerator=None, denominator=None))
    if spec.get("verified"):
        metrics.append(metric(db, "verification_rate", table, "verified_at IS NOT NULL", where))
    else:
        metrics.append(QualityMetric(key="verification_rate", value=None, numerator=None, denominator=None))
    optional = {}
    for field, condition in spec["optional"].items():
        row = db.execute(text(f"SELECT count(*) FILTER (WHERE {condition}) AS n, count(*) AS d FROM {table} WHERE {where}"), params()).one()
        optional[field] = round(row.n / row.d, 4) if row.d else 0.0
    return DatasetQuality(id=dataset_id, metrics=metrics, optional_fields=optional)


def dataset_history(db: Session, dataset_id: str, limit: int = 50) -> list[HistoryItem]:
    rows = db.execute(
        text(
            "SELECT id, step, dataset, status, started_at, finished_at, rows_ok, rows_failed, file_name, user_email, message, rows FROM etl_runs "
            "WHERE dataset = :d OR step = :s ORDER BY started_at DESC, id DESC LIMIT :limit"
        ),
        {"d": dataset_id, "s": HISTORY_STEPS.get(dataset_id, dataset_id), "limit": limit},
    ).all()
    return [
        HistoryItem(
            id=row.id,
            step=row.step,
            dataset=row.dataset,
            status=row.status,
            started_at=row.started_at,
            finished_at=row.finished_at,
            rows_ok=row.rows_ok if row.rows_ok is not None else row.rows,
            rows_failed=row.rows_failed,
            file_name=row.file_name,
            user_email=row.user_email,
            message=row.message,
        )
        for row in rows
    ]
