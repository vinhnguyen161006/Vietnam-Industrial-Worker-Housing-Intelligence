from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.market import CommuneMarket, ProvinceMarket

COMMUNE_SQL = text(
    "SELECT commune_code, commune_name, unit_type, population, gis_area_km2::float AS area FROM communes "
    "WHERE commune_code = :commune AND province_code = :province"
)
TOTALS_SQL = text(
    "SELECT count(*) AS communes, sum(population)::bigint AS population, sum(gis_area_km2)::float AS area FROM communes WHERE province_code = :province"
)
PROVINCE_SQL = text("SELECT province_name FROM provinces WHERE province_code = :province")
POIS_SQL = text("SELECT category, count(*) AS total FROM pois WHERE (CAST(:commune AS text) IS NULL OR commune_code = :commune) GROUP BY category")
ROADS_SQL = text(
    "SELECT road_class, round(sum(length_m) / 1000.0, 2)::float AS km FROM roads "
    "WHERE (CAST(:commune AS text) IS NULL OR commune_code = :commune) GROUP BY road_class"
)
COMPANIES_SQL = text("SELECT count(*) FROM companies WHERE (CAST(:commune AS text) IS NULL OR commune_code = :commune)")
PARKS_SQL = text(
    "SELECT count(*) FROM industrial_parks p WHERE p.province_code = :province AND ("
    "CAST(:commune AS text) IS NULL OR EXISTS (SELECT 1 FROM communes c WHERE c.commune_code = :commune AND ST_Contains(c.geometry, p.location)))"
)


def counts(db: Session, commune: str | None) -> dict:
    province = get_settings().focus_province
    params = {"commune": commune, "province": province}
    pois = {row.category: row.total for row in db.execute(POIS_SQL, params)}
    return {
        "poi_counts": pois,
        "poi_total": sum(pois.values()),
        "road_km": {row.road_class: row.km for row in db.execute(ROADS_SQL, params)},
        "companies": db.execute(COMPANIES_SQL, params).scalar_one(),
        "parks": db.execute(PARKS_SQL, params).scalar_one(),
    }


def density(population: int | None, area: float) -> float | None:
    return round(population / area, 1) if population is not None and area > 0 else None


def commune_market(db: Session, commune_code: str) -> CommuneMarket | None:
    row = db.execute(COMMUNE_SQL, {"commune": commune_code, "province": get_settings().focus_province}).one_or_none()
    if row is None:
        return None
    return CommuneMarket(
        commune_code=row.commune_code,
        commune_name=row.commune_name,
        unit_type=row.unit_type,
        population=row.population,
        area_km2=row.area,
        density=density(row.population, row.area),
        **counts(db, commune_code),
    )


def province_market(db: Session) -> ProvinceMarket:
    province = get_settings().focus_province
    totals = db.execute(TOTALS_SQL, {"province": province}).one()
    name = db.execute(PROVINCE_SQL, {"province": province}).scalar_one()
    return ProvinceMarket(
        province_code=province,
        province_name=name,
        communes=totals.communes,
        population=totals.population,
        area_km2=totals.area,
        density=density(totals.population, totals.area),
        **counts(db, None),
    )
