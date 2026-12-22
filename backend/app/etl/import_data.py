from datetime import date, datetime, timezone

import geopandas as gpd
import pandas as pd
from geoalchemy2.shape import from_shape
from shapely.geometry import Point
from sqlalchemy import func, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.etl.industry import KEYWORD_RULES
from app.etl.quality import build_spatial_checks
from app.models import (
    Commune,
    DataQuality,
    DataSource,
    EtlRun,
    IndustrialPark,
    PopulationStatistic,
    Province,
)

BOUNDARY_SOURCE = {
    "source_name": "Vietnam province boundaries (GIS dataset, thanglequoc/vietnamese-provinces-database)",
    "publisher": "Open-source compilation of official administrative GIS data",
    "source_url": "https://github.com/thanglequoc/vietnamese-provinces-database",
    "data_description": "Province boundary polygons for the 34 provincial-level units under Decision 19/2025/QD-TTg",
    "statistical_year": 2025,
    "administrative_version": "2025-07-01",
    "license": "MIT",
    "file_format": "GeoJSON",
    "data_status": "derived",
    "confidence_level": "A",
    "notes": "Pinned to commit 8b78ba5118715e1fa81769286724db79346abf52. Repackaged from official sources; verify before publication.",
}

WARD_SOURCE = {
    "source_name": "Vietnam commune and ward boundaries (GIS dataset, thanglequoc/vietnamese-provinces-database)",
    "publisher": "Open-source compilation of official administrative GIS data",
    "source_url": "https://github.com/thanglequoc/vietnamese-provinces-database",
    "data_description": "Commune and ward polygons (3,321 units) of the 2025 structure, one GeoJSON file per unit",
    "statistical_year": 2025,
    "administrative_version": "2025-07-01",
    "license": "MIT",
    "file_format": "GeoJSON",
    "data_status": "derived",
    "confidence_level": "A",
    "notes": "Pinned to commit 8b78ba5118715e1fa81769286724db79346abf52. Unit types follow the 2025 structure in the source file.",
}

POPULATION_SOURCE = {
    "source_name": "General Statistics Office of Vietnam, Statistical Yearbook 2025 - Population and population density by province",
    "publisher": "National Statistics Office (NSO), Vietnam",
    "source_url": "https://nso.gov.vn/wp-content/uploads/2026/07/NG-TOAN-QUOC-2025_WM.pdf",
    "data_description": "Average population (thousand persons) and population density (persons/km2), statistics page 101-102 (PDF pages 102-103)",
    "statistical_year": 2025,
    "administrative_version": "2025-07-01",
    "license": None,
    "file_format": "PDF (transcribed to CSV)",
    "data_status": "derived",
    "confidence_level": "B",
    "notes": "NSO table uses the 63 former provinces; aggregated to 34 units per Resolution 202/2025/QH15. Area is derived from NSO density; area reference date 31/12/2023.",
}


def upsert_source(session: Session, payload: dict) -> int:
    values = {"collection_date": date.today(), **payload}
    statement = insert(DataSource).values(**values)
    statement = statement.on_conflict_do_update(
        constraint="uq_data_sources_name_year",
        set_={key: statement.excluded[key] for key in values if key not in ("source_name", "statistical_year")},
    ).returning(DataSource.id)
    return session.execute(statement).scalar_one()


def upsert_provinces(session: Session, boundaries: gpd.GeoDataFrame, source_id: int) -> None:
    rows = [
        {
            "province_code": row.province_code,
            "province_name": row.province_name,
            "province_name_en": row.province_name_en,
            "unit_type": row.unit_type,
            "administrative_version": BOUNDARY_SOURCE["administrative_version"],
            "geometry": from_shape(row.geometry, srid=4326),
            "geometry_source_id": source_id,
        }
        for row in boundaries.itertuples()
    ]
    statement = insert(Province).values(rows)
    statement = statement.on_conflict_do_update(
        index_elements=[Province.province_code],
        set_={
            "province_name": statement.excluded.province_name,
            "province_name_en": statement.excluded.province_name_en,
            "unit_type": statement.excluded.unit_type,
            "administrative_version": statement.excluded.administrative_version,
            "geometry": statement.excluded.geometry,
            "geometry_source_id": statement.excluded.geometry_source_id,
            "updated_at": func.now(),
        },
    )
    session.execute(statement)


def upsert_population(session: Session, population: pd.DataFrame, source_id: int) -> None:
    rows = [
        {
            "province_code": row.province_code,
            "statistical_year": int(row.statistical_year),
            "population": int(row.population),
            "area_km2": float(row.area_km2),
            "population_density": float(row.population_density),
            "source_id": source_id,
        }
        for row in population.itertuples()
    ]
    statement = insert(PopulationStatistic).values(rows)
    statement = statement.on_conflict_do_update(
        constraint="uq_population_statistics_key",
        set_={
            "population": statement.excluded.population,
            "area_km2": statement.excluded.area_km2,
            "population_density": statement.excluded.population_density,
        },
    )
    session.execute(statement)


def commune_rows(communes: gpd.GeoDataFrame, commune_population: pd.DataFrame, ward_source_id: int) -> list[dict]:
    population_by_code = commune_population.set_index("commune_code")
    rows = []
    for row in communes.itertuples():
        has_population = row.commune_code in population_by_code.index
        population = population_by_code.loc[row.commune_code] if has_population else None
        rows.append(
            {
                "commune_code": row.commune_code,
                "province_code": row.province_code,
                "commune_name": row.commune_name,
                "commune_name_en": row.commune_name_en,
                "unit_type": row.unit_type,
                "administrative_version": BOUNDARY_SOURCE["administrative_version"],
                "geometry": from_shape(row.geometry, srid=4326),
                "gis_area_km2": row.gis_area_km2,
                "population": int(population["population"]) if has_population else None,
                "population_year": int(population["reference_year"]) if has_population else None,
                "population_source_id": int(population["population_source_id"]) if has_population else None,
                "population_worldpop": int(population["population_worldpop"]) if has_population and pd.notna(population["population_worldpop"]) else None,
                "geometry_source_id": ward_source_id,
                "confidence_level": population["confidence_level"] if has_population else None,
            }
        )
    return rows


def upsert_csv_sources(session: Session, table: pd.DataFrame, id_column: str = "source_id") -> pd.DataFrame:
    if table.empty:
        return table
    frame = table.copy()
    frame[id_column] = None
    for (source_name, reference_year), group in frame.groupby(["source_name", "reference_year"]):
        first = group.iloc[0]
        source_id = upsert_source(
            session,
            {
                "source_name": source_name,
                "publisher": first["publisher"],
                "source_url": first["source_url"],
                "data_description": first["data_description"],
                "statistical_year": int(reference_year),
                "administrative_version": BOUNDARY_SOURCE["administrative_version"],
                "license": first["license"] or None,
                "file_format": first["file_format"],
                "data_status": first["data_status"],
                "confidence_level": first["confidence_level"],
                "collection_date": date.fromisoformat(first["access_date"]),
                "notes": first["notes"] or None,
            },
        )
        frame.loc[group.index, id_column] = source_id
    return frame


def upsert_communes(session: Session, communes: gpd.GeoDataFrame, commune_population: pd.DataFrame, ward_source_id: int) -> None:
    rows = commune_rows(communes, commune_population, ward_source_id)
    if not rows:
        return
    statement = insert(Commune).values(rows)
    statement = statement.on_conflict_do_update(
        index_elements=[Commune.commune_code],
        set_={
            "province_code": statement.excluded.province_code,
            "commune_name": statement.excluded.commune_name,
            "commune_name_en": statement.excluded.commune_name_en,
            "unit_type": statement.excluded.unit_type,
            "administrative_version": statement.excluded.administrative_version,
            "geometry": statement.excluded.geometry,
            "gis_area_km2": statement.excluded.gis_area_km2,
            "population": statement.excluded.population,
            "population_year": statement.excluded.population_year,
            "population_source_id": statement.excluded.population_source_id,
            "population_worldpop": statement.excluded.population_worldpop,
            "geometry_source_id": statement.excluded.geometry_source_id,
            "confidence_level": statement.excluded.confidence_level,
            "updated_at": func.now(),
        },
    )
    session.execute(statement)


def upsert_quality(session: Session, rows: list[dict]) -> None:
    statement = insert(DataQuality).values(rows)
    statement = statement.on_conflict_do_update(
        constraint="uq_data_quality_check_scope",
        set_={
            "status": statement.excluded.status,
            "observed": statement.excluded.observed,
            "expected": statement.excluded.expected,
            "threshold": statement.excluded.threshold,
            "message": statement.excluded.message,
            "run_at": statement.excluded.run_at,
        },
    )
    session.execute(statement)


def located(frame: pd.DataFrame) -> pd.DataFrame:
    if frame.empty:
        return frame
    return frame[frame["latitude"].notna() & frame["longitude"].notna()]


def point(row) -> object:
    return from_shape(Point(float(row.longitude), float(row.latitude)), srid=4326)


def upsert_rows(session: Session, model, rows: list[dict], conflict: dict, update_columns: list[str]) -> None:
    if not rows:
        return
    statement = insert(model).values(rows)
    statement = statement.on_conflict_do_update(
        **conflict, set_={column: statement.excluded[column] for column in update_columns}
    )
    session.execute(statement)


def upsert_parks(session: Session, parks: pd.DataFrame) -> int:
    frame = located(parks)
    rows = [
        {
            "park_code": row.park_code,
            "province_code": row.province_code,
            "name": row.name,
            "status": row.status,
            "area_ha": float(row.area_ha),
            "occupancy": None if pd.isna(row.occupancy) else float(row.occupancy),
            "location": point(row),
            "notes": row.row_notes or None,
            "source_id": int(row.source_id),
            "confidence_level": row.confidence_level,
        }
        for row in frame.itertuples()
    ]
    upsert_rows(
        session,
        IndustrialPark,
        rows,
        {"index_elements": [IndustrialPark.park_code]},
        ["province_code", "name", "status", "area_ha", "occupancy", "location", "notes", "source_id", "confidence_level"],
    )
    return len(rows)


def log_etl_run(session: Session, step: str, started_at: datetime, rows: int, message: str | None = None, dataset: str | None = None) -> None:
    session.add(
        EtlRun(step=step, started_at=started_at, finished_at=datetime.now(timezone.utc), status="success", rows=rows, rows_ok=rows, message=message, dataset=dataset)
    )


PROVINCE_TABLES = ("housing_projects", "industrial_parks", "province_workers", "rental_prices", "road_calibration", "population_statistics", "communes")
SOURCE_REFERENCES_SQL = text(
    "SELECT kcu.table_name, kcu.column_name FROM information_schema.table_constraints tc "
    "JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema "
    "JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema "
    "WHERE tc.constraint_type = 'FOREIGN KEY' AND ccu.table_name = 'data_sources' AND tc.table_schema = 'public'"
)


def keep_province(frame, province: str):
    if frame.empty:
        return frame
    return frame[frame["province_code"] == province]


def purge_other_provinces(session: Session, province: str) -> None:
    for table in PROVINCE_TABLES:
        session.execute(text(f"DELETE FROM {table} WHERE province_code <> :p"), {"p": province})
    session.execute(text("DELETE FROM provinces WHERE province_code <> :p"), {"p": province})
    session.execute(text("DELETE FROM data_quality WHERE scope <> :scope OR check_name LIKE 'housing%'"), {"scope": f"province:{province}"})


def purge_unused_sources(session: Session) -> int:
    references = session.execute(SOURCE_REFERENCES_SQL).all()
    used = " UNION ".join(f'SELECT "{column}" AS id FROM "{table}" WHERE "{column}" IS NOT NULL' for table, column in references)
    return session.execute(text(f"DELETE FROM data_sources WHERE id NOT IN ({used})")).rowcount


def seed_industry_keywords(session: Session) -> None:
    for code, keywords in KEYWORD_RULES:
        session.execute(text("UPDATE industry_categories SET keywords = :keywords WHERE code = :code"), {"keywords": [word.strip() for word in keywords], "code": code})


def import_all(
    session: Session,
    focus: str,
    boundaries: gpd.GeoDataFrame,
    population: pd.DataFrame,
    communes: gpd.GeoDataFrame,
    commune_population: pd.DataFrame,
    quality_rows: list[dict],
    parks: pd.DataFrame | None = None,
) -> tuple[dict[str, int], list[dict]]:
    started_at = datetime.now(timezone.utc)
    purge_other_provinces(session, focus)
    seed_industry_keywords(session)
    boundary_source_id = upsert_source(session, BOUNDARY_SOURCE)
    population_source_id = upsert_source(session, POPULATION_SOURCE)
    ward_source_id = upsert_source(session, WARD_SOURCE)
    upsert_provinces(session, boundaries, boundary_source_id)
    upsert_population(session, population, population_source_id)
    loaded = upsert_csv_sources(session, commune_population, "population_source_id")
    upsert_communes(session, communes, loaded, ward_source_id)
    log_etl_run(session, "boundaries", started_at, len(boundaries) + len(communes), dataset="boundaries")
    park_started = datetime.now(timezone.utc)
    if parks is None or parks.empty:
        count = 0
        log_etl_run(session, "parks", park_started, 0, "no input file or no rows")
    else:
        session.execute(text("DELETE FROM industrial_parks"))
        count = upsert_parks(session, upsert_csv_sources(session, parks))
        log_etl_run(session, "parks", park_started, count)
    spatial_rows = build_spatial_checks(session, datetime.now(timezone.utc))
    all_rows = [*quality_rows, *spatial_rows]
    upsert_quality(session, all_rows)
    session.commit()
    return {"parks": count}, all_rows
