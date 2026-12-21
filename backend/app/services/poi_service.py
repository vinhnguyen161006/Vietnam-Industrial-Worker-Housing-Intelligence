from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Commune, DataSource, Poi
from app.schemas.common import Page
from app.schemas.poi import PoiItem, PoiUpdate
from app.services.park_service import paginate
from app.services.spatial import BBox, bbox_condition

COLUMNS = (
    Poi,
    func.ST_Y(Poi.geometry).label("lat"),
    func.ST_X(Poi.geometry).label("lng"),
    Commune.commune_name.label("commune_name"),
    DataSource.source_name.label("source_name"),
    DataSource.source_url.label("source_url"),
    DataSource.collection_date.label("source_date"),
)


def base_statement():
    return (
        select(*COLUMNS)
        .join(DataSource, DataSource.id == Poi.source_id)
        .outerjoin(Commune, Commune.commune_code == Poi.commune_code)
    )


def to_item(row) -> PoiItem:
    poi = row.Poi
    return PoiItem(
        id=poi.id,
        name=poi.name,
        category=poi.category,
        subtype=poi.subtype,
        commune_code=poi.commune_code,
        commune_name=row.commune_name,
        park_code=poi.park_code,
        latitude=row.lat,
        longitude=row.lng,
        source_id=poi.source_id,
        source_name=row.source_name,
        source_url=row.source_url,
        source_date=row.source_date,
        verified_at=poi.verified_at,
        edited_at=poi.edited_at,
        confidence_level=poi.confidence_level,
    )


def list_pois(
    db: Session,
    category: str | None,
    commune: str | None,
    q: str | None,
    page: int,
    page_size: int,
    bbox: BBox | None = None,
    source: int | None = None,
    park: str | None = None,
) -> Page[PoiItem]:
    statement = base_statement()
    if category:
        statement = statement.where(Poi.category == category)
    if commune:
        statement = statement.where(Poi.commune_code == commune)
    if source:
        statement = statement.where(Poi.source_id == source)
    if park:
        statement = statement.where(Poi.park_code == park)
    if q:
        statement = statement.where(func.unaccent(Poi.name).ilike(func.unaccent(f"%{q}%")))
    condition = bbox_condition(Poi.geometry, bbox)
    if condition is not None:
        statement = statement.where(condition)
    total, rows = paginate(db, statement.order_by(Poi.id), page, page_size)
    return Page[PoiItem](items=[to_item(row) for row in rows], total=total, page=page, page_size=page_size)


def get_poi(db: Session, poi_id: int) -> PoiItem | None:
    row = db.execute(base_statement().where(Poi.id == poi_id)).one_or_none()
    return to_item(row) if row else None


def update_poi(db: Session, poi_id: int, payload: PoiUpdate) -> PoiItem | None:
    poi = db.get(Poi, poi_id)
    if poi is None:
        return None
    changes = payload.model_dump(exclude_unset=True)
    latitude, longitude = changes.pop("latitude", None), changes.pop("longitude", None)
    if (latitude is None) != (longitude is None):
        raise ValueError("latitude and longitude must be set together")
    for field, value in changes.items():
        if value is None and field != "name":
            raise ValueError(f"{field} cannot be empty")
        setattr(poi, field, value)
    if latitude is not None:
        poi.geometry = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
        poi.commune_code = (
            select(Commune.commune_code).where(func.ST_Contains(Commune.geometry, func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326))).limit(1).scalar_subquery()
        )
    poi.edited_at = datetime.now(timezone.utc)
    db.commit()
    return get_poi(db, poi_id)


def delete_poi(db: Session, poi_id: int) -> bool:
    poi = db.get(Poi, poi_id)
    if poi is None:
        return False
    db.delete(poi)
    db.commit()
    return True


def verify_poi(db: Session, poi_id: int, email: str) -> PoiItem | None:
    poi = db.get(Poi, poi_id)
    if poi is None:
        return None
    poi.verified_at = datetime.now(timezone.utc)
    poi.verified_by = email
    db.commit()
    return get_poi(db, poi_id)
