from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Poi
from app.schemas.common import Page
from app.schemas.poi import PoiItem
from app.services.park_service import paginate


def list_pois(db: Session, category: str | None, commune: str | None, q: str | None, page: int, page_size: int) -> Page[PoiItem]:
    statement = select(Poi, func.ST_Y(Poi.geometry).label("lat"), func.ST_X(Poi.geometry).label("lng"))
    if category:
        statement = statement.where(Poi.category == category)
    if commune:
        statement = statement.where(Poi.commune_code == commune)
    if q:
        statement = statement.where(func.unaccent(Poi.name).ilike(func.unaccent(f"%{q}%")))
    total, rows = paginate(db, statement.order_by(Poi.id), page, page_size)
    items = [
        PoiItem(
            id=row.Poi.id,
            name=row.Poi.name,
            category=row.Poi.category,
            subtype=row.Poi.subtype,
            commune_code=row.Poi.commune_code,
            latitude=row.lat,
            longitude=row.lng,
            confidence_level=row.Poi.confidence_level,
        )
        for row in rows
    ]
    return Page[PoiItem](items=items, total=total, page=page, page_size=page_size)
