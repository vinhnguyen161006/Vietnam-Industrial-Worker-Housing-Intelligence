from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Commune, CommuneAccess, IndustrialPark
from app.schemas.province import LatLng
from app.schemas.route import NearestPark


def nearest_park(db: Session, commune_code: str) -> NearestPark | None:
    point = func.ST_PointOnSurface(Commune.geometry)
    row = db.execute(
        select(
            Commune.commune_code,
            Commune.commune_name,
            IndustrialPark.park_code,
            IndustrialPark.name.label("park_name"),
            CommuneAccess.metres,
            func.ST_Y(point).label("commune_lat"),
            func.ST_X(point).label("commune_lng"),
            func.ST_Y(IndustrialPark.location).label("park_lat"),
            func.ST_X(IndustrialPark.location).label("park_lng"),
        )
        .join(CommuneAccess, CommuneAccess.commune_code == Commune.commune_code)
        .join(IndustrialPark, IndustrialPark.park_code == CommuneAccess.park_code)
        .where(Commune.commune_code == commune_code)
        .order_by(CommuneAccess.metres)
        .limit(1)
    ).first()
    if row is None:
        return None
    return NearestPark(
        commune_code=row.commune_code,
        commune_name=row.commune_name,
        park_code=row.park_code,
        park_name=row.park_name,
        straight_m=float(row.metres),
        commune=LatLng(lat=row.commune_lat, lng=row.commune_lng),
        park=LatLng(lat=row.park_lat, lng=row.park_lng),
    )
