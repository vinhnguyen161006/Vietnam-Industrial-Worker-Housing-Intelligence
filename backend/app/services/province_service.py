from sqlalchemy import Select, func, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.models import DataSource, PopulationStatistic, Province
from app.schemas.common import Page
from app.schemas.data_source import SourceRef
from app.schemas.province import LatLng, ProvinceDetail, ProvinceSummary


def latest_year(db: Session) -> int | None:
    return db.scalar(select(func.max(PopulationStatistic.statistical_year)))


def population_subquery(year: int | None):
    picked = (
        select(PopulationStatistic)
        .where(PopulationStatistic.statistical_year == year)
        .ext(distinct_on(PopulationStatistic.province_code))
        .order_by(PopulationStatistic.province_code, PopulationStatistic.source_id.desc())
        .subquery("picked_population")
    )
    return (
        select(
            picked.c.province_code,
            picked.c.statistical_year,
            picked.c.population,
            picked.c.area_km2,
            picked.c.population_density,
            picked.c.source_id,
            func.rank().over(order_by=picked.c.population.desc()).label("population_rank"),
            func.rank().over(order_by=picked.c.population_density.desc()).label("density_rank"),
        )
        .subquery("population_year")
    )


def name_matches(q: str):
    pattern = func.unaccent(f"%{q}%")
    return or_(
        func.unaccent(Province.province_name).ilike(pattern),
        func.unaccent(Province.province_name_en).ilike(pattern),
        Province.province_code.ilike(f"%{q}%"),
    )


def summary_statement(stats) -> Select:
    return (
        select(
            Province.province_code,
            Province.province_name,
            Province.province_name_en,
            Province.unit_type,
            Province.administrative_version,
            stats.c.statistical_year,
            stats.c.population,
            stats.c.area_km2,
            stats.c.population_density,
            stats.c.population_rank,
            stats.c.density_rank,
        )
        .select_from(Province)
        .outerjoin(stats, stats.c.province_code == Province.province_code)
    )


def to_summary(row) -> ProvinceSummary:
    return ProvinceSummary(
        province_code=row.province_code,
        province_name=row.province_name,
        province_name_en=row.province_name_en,
        unit_type=row.unit_type,
        administrative_version=row.administrative_version,
        statistical_year=row.statistical_year,
        population=row.population,
        area_km2=float(row.area_km2) if row.area_km2 is not None else None,
        population_density=float(row.population_density) if row.population_density is not None else None,
    )


def list_provinces(db: Session, q: str | None, page: int, page_size: int) -> Page[ProvinceSummary]:
    statement = summary_statement(population_subquery(latest_year(db)))
    if q:
        statement = statement.where(name_matches(q))
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    rows = db.execute(
        statement.order_by(Province.province_code).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return Page[ProvinceSummary](
        items=[to_summary(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_province(db: Session, province_code: str) -> ProvinceDetail | None:
    stats = population_subquery(latest_year(db))
    point = func.ST_PointOnSurface(Province.geometry)
    statement = (
        summary_statement(stats)
        .add_columns(
            func.ST_Y(point).label("lat"),
            func.ST_X(point).label("lng"),
            Province.geometry_source_id,
            stats.c.source_id.label("population_source_id"),
        )
        .where(Province.province_code == province_code)
    )
    row = db.execute(statement).one_or_none()
    if row is None:
        return None
    geometry_source = db.get(DataSource, row.geometry_source_id)
    population_source = db.get(DataSource, row.population_source_id) if row.population_source_id else None
    return ProvinceDetail(
        **to_summary(row).model_dump(),
        population_rank=row.population_rank,
        density_rank=row.density_rank,
        province_count=db.scalar(select(func.count()).select_from(Province)),
        label_point=LatLng(lat=row.lat, lng=row.lng),
        population_source=SourceRef.model_validate(population_source) if population_source else None,
        geometry_source=SourceRef.model_validate(geometry_source),
    )
