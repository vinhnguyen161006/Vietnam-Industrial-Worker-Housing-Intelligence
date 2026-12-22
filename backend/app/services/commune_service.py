from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Commune, DataQuality, DataSource, Province
from app.schemas.common import LatLng, Page
from app.schemas.commune import CommuneDetail, CommuneSummary, QualityCheck
from app.schemas.data_source import SourceRef


def ensure_province(db: Session, province_code: str) -> None:
    if db.scalar(select(Province.id).where(Province.province_code == province_code)) is None:
        raise LookupError(f"Province {province_code} not found")


def to_summary(commune: Commune) -> CommuneSummary:
    area = float(commune.gis_area_km2)
    population = commune.population
    return CommuneSummary(
        commune_code=commune.commune_code,
        commune_name=commune.commune_name,
        commune_name_en=commune.commune_name_en,
        unit_type=commune.unit_type,
        province_code=commune.province_code,
        administrative_version=commune.administrative_version,
        gis_area_km2=area,
        population=population,
        population_year=commune.population_year,
        population_density=population / area if population is not None else None,
        confidence_level=commune.confidence_level,
        population_status="loaded" if population is not None else "no data",
        population_worldpop=commune.population_worldpop,
    )


COMMUNE_SORTS = {
    "code": Commune.commune_code,
    "name": Commune.commune_name,
    "density": (Commune.population / Commune.gis_area_km2).desc().nulls_last(),
}


def list_communes(
    db: Session, province: str | None, q: str | None, page: int, page_size: int, sort: str = "code"
) -> Page[CommuneSummary]:
    statement = select(Commune)
    if province:
        ensure_province(db, province)
        statement = statement.where(Commune.province_code == province)
    if q:
        statement = statement.where(name_matches_commune(q))
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    rows = db.scalars(
        statement.order_by(COMMUNE_SORTS[sort]).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return Page[CommuneSummary](
        items=[to_summary(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def name_matches_commune(q: str):
    pattern = func.unaccent(f"%{q}%")
    return or_(
        func.unaccent(Commune.commune_name).ilike(pattern),
        func.unaccent(Commune.commune_name_en).ilike(pattern),
        Commune.commune_code.ilike(f"%{q}%"),
    )


def get_commune(db: Session, commune_code: str) -> CommuneDetail | None:
    commune = db.scalar(select(Commune).where(Commune.commune_code == commune_code))
    if commune is None:
        return None
    point = db.execute(
        select(
            func.ST_Y(func.ST_PointOnSurface(Commune.geometry)).label("lat"),
            func.ST_X(func.ST_PointOnSurface(Commune.geometry)).label("lng"),
        ).where(Commune.id == commune.id)
    ).one()
    population_source = db.get(DataSource, commune.population_source_id) if commune.population_source_id else None
    geometry_source = db.get(DataSource, commune.geometry_source_id)
    return CommuneDetail(
        **to_summary(commune).model_dump(),
        label_point=LatLng(lat=point.lat, lng=point.lng),
        population_source=SourceRef.model_validate(population_source) if population_source else None,
        geometry_source=SourceRef.model_validate(geometry_source),
    )


def list_quality_checks(db: Session, scope: str | None, status: str | None = None) -> Page[QualityCheck]:
    statement = select(DataQuality)
    if scope:
        statement = statement.where(DataQuality.scope == scope)
    if status:
        statement = statement.where(DataQuality.status == status)
    rows = db.scalars(statement.order_by(DataQuality.check_name, DataQuality.scope)).all()
    items = [
        QualityCheck(
            check_name=row.check_name,
            scope=row.scope,
            status=row.status,
            observed=float(row.observed) if row.observed is not None else None,
            expected=float(row.expected) if row.expected is not None else None,
            threshold=float(row.threshold) if row.threshold is not None else None,
            message=row.message,
            run_at=row.run_at,
        )
        for row in rows
    ]
    return Page[QualityCheck](items=items, total=len(items), page=1, page_size=max(len(items), 1))
