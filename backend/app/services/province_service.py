from sqlalchemy import Select, func, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.models import DataSource, PopulationStatistic, Province
from app.schemas.common import Page
from app.schemas.data_source import SourceRef
from app.schemas.province import LatLng, ProvinceDetail, ProvinceSummary


def latest_population_subquery():
    return (
        select(PopulationStatistic)
        .ext(distinct_on(PopulationStatistic.province_code))
        .order_by(
            PopulationStatistic.province_code,
            PopulationStatistic.statistical_year.desc(),
            PopulationStatistic.source_id.desc(),
        )
        .subquery("latest_population")
    )


def _summary_statement(latest) -> Select:
    return (
        select(
            Province.province_code,
            Province.province_name,
            Province.province_name_en,
            Province.unit_type,
            Province.administrative_version,
            latest.c.statistical_year,
            latest.c.population,
            latest.c.area_km2,
            latest.c.population_density,
        )
        .select_from(Province)
        .outerjoin(latest, latest.c.province_code == Province.province_code)
    )


def _to_summary(row) -> ProvinceSummary:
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
    statement = _summary_statement(latest_population_subquery())
    if q:
        pattern = f"%{q}%"
        statement = statement.where(
            or_(
                Province.province_name.ilike(pattern),
                Province.province_name_en.ilike(pattern),
                Province.province_code.ilike(pattern),
            )
        )
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    rows = db.execute(
        statement.order_by(Province.province_code).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return Page[ProvinceSummary](
        items=[_to_summary(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_province(db: Session, province_code: str) -> ProvinceDetail | None:
    latest = latest_population_subquery()
    point = func.ST_PointOnSurface(Province.geometry)
    statement = (
        _summary_statement(latest)
        .add_columns(
            func.ST_Y(point).label("lat"),
            func.ST_X(point).label("lng"),
            Province.geometry_source_id,
            latest.c.source_id.label("population_source_id"),
        )
        .where(Province.province_code == province_code)
    )
    row = db.execute(statement).one_or_none()
    if row is None:
        return None
    geometry_source = db.get(DataSource, row.geometry_source_id)
    population_source = db.get(DataSource, row.population_source_id) if row.population_source_id else None
    return ProvinceDetail(
        **_to_summary(row).model_dump(),
        label_point=LatLng(lat=row.lat, lng=row.lng),
        population_source=SourceRef.model_validate(population_source) if population_source else None,
        geometry_source=SourceRef.model_validate(geometry_source),
    )
