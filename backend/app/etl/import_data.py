from datetime import date

import geopandas as gpd
import pandas as pd
from geoalchemy2.shape import from_shape
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Commune, DataQuality, DataSource, PopulationStatistic, Province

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
                "geometry_source_id": ward_source_id,
                "confidence_level": population["confidence_level"] if has_population else None,
            }
        )
    return rows


def upsert_commune_population_sources(session: Session, commune_population: pd.DataFrame) -> pd.DataFrame:
    if commune_population.empty:
        return commune_population
    frame = commune_population.copy()
    frame["population_source_id"] = None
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
        frame.loc[group.index, "population_source_id"] = source_id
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


def import_all(
    session: Session,
    boundaries: gpd.GeoDataFrame,
    population: pd.DataFrame,
    communes: gpd.GeoDataFrame,
    commune_population: pd.DataFrame,
    quality_rows: list[dict],
) -> None:
    boundary_source_id = upsert_source(session, BOUNDARY_SOURCE)
    population_source_id = upsert_source(session, POPULATION_SOURCE)
    ward_source_id = upsert_source(session, WARD_SOURCE)
    upsert_provinces(session, boundaries, boundary_source_id)
    upsert_population(session, population, population_source_id)
    loaded = upsert_commune_population_sources(session, commune_population)
    upsert_communes(session, communes, loaded, ward_source_id)
    upsert_quality(session, quality_rows)
    session.commit()
