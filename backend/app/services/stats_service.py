from statistics import median

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.analytics import CommuneProfile, CommuneStats

COMMUNES_SQL = text(
    "SELECT commune_code, commune_name, unit_type, population, population_year, gis_area_km2::float AS area "
    "FROM communes WHERE province_code = :province ORDER BY commune_code"
)
POI_COUNTS_SQL = text(
    "SELECT commune_code, category, count(*) AS total FROM pois "
    "WHERE commune_code IS NOT NULL "
    "AND (CAST(:group AS text) IS NULL OR category = CAST(:group AS text)) "
    "AND (CAST(:source AS integer) IS NULL OR source_id = CAST(:source AS integer)) "
    "GROUP BY commune_code, category"
)
COMPANY_COUNTS_SQL = text(
    "SELECT commune_code, industry_code, count(*) AS total FROM companies "
    "WHERE commune_code IS NOT NULL "
    "AND (CAST(:industry AS text) IS NULL OR industry_code = CAST(:industry AS text)) "
    "AND (CAST(:location_type AS text) IS NULL OR location_type = CAST(:location_type AS text)) "
    "GROUP BY commune_code, industry_code"
)
ROAD_KM_SQL = text(
    "SELECT commune_code, road_class, sum(length_m) / 1000.0 AS km FROM roads WHERE commune_code IS NOT NULL GROUP BY commune_code, road_class"
)
PARKS_SQL = text(
    "SELECT c.commune_code, count(*) AS total FROM communes c JOIN industrial_parks p ON ST_Contains(c.geometry, p.location) "
    "WHERE c.province_code = :province GROUP BY c.commune_code"
)


def density(population: int | None, area: float) -> float | None:
    return round(population / area, 1) if population is not None and area > 0 else None


def commune_stats(
    db: Session,
    poi_group: str | None = None,
    poi_source: int | None = None,
    industry: str | None = None,
    location_type: str | None = None,
) -> list[CommuneStats]:
    province = get_settings().focus_province
    pois: dict[str, dict[str, int]] = {}
    for row in db.execute(POI_COUNTS_SQL, {"group": poi_group, "source": poi_source}):
        pois.setdefault(row.commune_code, {})[row.category] = row.total
    companies: dict[str, dict[str, int]] = {}
    for row in db.execute(COMPANY_COUNTS_SQL, {"industry": industry, "location_type": location_type}):
        companies.setdefault(row.commune_code, {})[row.industry_code] = row.total
    roads: dict[str, dict[str, float]] = {}
    for row in db.execute(ROAD_KM_SQL):
        roads.setdefault(row.commune_code, {})[row.road_class] = round(float(row.km), 2)
    parks = {row.commune_code: row.total for row in db.execute(PARKS_SQL, {"province": province})}
    items = []
    for row in db.execute(COMMUNES_SQL, {"province": province}):
        poi_counts = pois.get(row.commune_code, {})
        company_counts = companies.get(row.commune_code, {})
        road_km = roads.get(row.commune_code, {})
        company_total = sum(company_counts.values())
        items.append(
            CommuneStats(
                commune_code=row.commune_code,
                commune_name=row.commune_name,
                unit_type=row.unit_type,
                population=row.population,
                population_year=row.population_year,
                area_km2=row.area,
                density=density(row.population, row.area),
                poi_counts=poi_counts,
                poi_total=sum(poi_counts.values()),
                company_counts=company_counts,
                company_total=company_total,
                companies_per_km2=round(company_total / row.area, 3) if row.area > 0 else 0.0,
                companies_per_1000_people=round(company_total / row.population * 1000, 3) if row.population else None,
                road_km=road_km,
                road_km_total=round(sum(road_km.values()), 2),
                parks=parks.get(row.commune_code, 0),
            )
        )
    return items


def province_medians(items: list[CommuneStats]) -> dict[str, float]:
    measured = [item for item in items if item.area_km2 > 0]
    values = {
        "population": [item.population for item in measured if item.population is not None],
        "density": [item.density for item in measured if item.density is not None],
        "pois_per_km2": [item.poi_total / item.area_km2 for item in measured],
        "companies_per_km2": [item.companies_per_km2 for item in measured],
        "road_km_per_km2": [item.road_km_total / item.area_km2 for item in measured],
    }
    return {key: round(float(median(numbers)), 3) for key, numbers in values.items() if numbers}


def get_commune_stats(db: Session, commune_code: str) -> CommuneProfile | None:
    items = commune_stats(db)
    found = next((item for item in items if item.commune_code == commune_code), None)
    return CommuneProfile(**found.model_dump(), medians=province_medians(items)) if found else None
