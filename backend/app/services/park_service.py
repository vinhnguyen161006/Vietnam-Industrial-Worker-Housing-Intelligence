from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import DataSource, IndustrialPark
from app.schemas.common import Page
from app.schemas.data_source import SourceRef
from app.schemas.park import ParkItem
from app.services.commune_service import ensure_province


def sources_by_id(db: Session, ids: set[int]) -> dict[int, SourceRef]:
    if not ids:
        return {}
    rows = db.scalars(select(DataSource).where(DataSource.id.in_(ids))).all()
    return {row.id: SourceRef.model_validate(row) for row in rows}


def paginate(db: Session, statement, page: int, page_size: int):
    total = db.scalar(select(func.count()).select_from(statement.order_by(None).subquery()))
    rows = db.execute(statement.offset((page - 1) * page_size).limit(page_size)).all()
    return total, rows


def list_parks(db: Session, province: str | None, status: str | None, page: int, page_size: int) -> Page[ParkItem]:
    statement = select(
        IndustrialPark,
        func.ST_Y(IndustrialPark.location).label("lat"),
        func.ST_X(IndustrialPark.location).label("lng"),
    )
    if province:
        ensure_province(db, province)
        statement = statement.where(IndustrialPark.province_code == province)
    if status:
        statement = statement.where(IndustrialPark.status == status)
    total, rows = paginate(db, statement.order_by(IndustrialPark.park_code), page, page_size)
    sources = sources_by_id(db, {row.IndustrialPark.source_id for row in rows})
    items = [park_item(row.IndustrialPark, row.lat, row.lng, sources) for row in rows]
    return Page[ParkItem](items=items, total=total, page=page, page_size=page_size)


def park_item(park: IndustrialPark, lat: float, lng: float, sources: dict[int, SourceRef]) -> ParkItem:
    return ParkItem(
        park_code=park.park_code,
        name=park.name,
        province_code=park.province_code,
        status=park.status,
        area_ha=float(park.area_ha),
        occupancy=float(park.occupancy) if park.occupancy is not None else None,
        latitude=lat,
        longitude=lng,
        notes=park.notes,
        confidence_level=park.confidence_level,
        source=sources[park.source_id],
    )


def get_park(db: Session, park_code: str) -> ParkItem | None:
    row = db.execute(
        select(
            IndustrialPark,
            func.ST_Y(IndustrialPark.location).label("lat"),
            func.ST_X(IndustrialPark.location).label("lng"),
        ).where(IndustrialPark.park_code == park_code)
    ).first()
    if row is None:
        return None
    return park_item(row.IndustrialPark, row.lat, row.lng, sources_by_id(db, {row.IndustrialPark.source_id}))
