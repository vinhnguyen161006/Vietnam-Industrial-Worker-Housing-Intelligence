from sqlalchemy import text
from sqlalchemy.orm import Session

from app.schemas.common import LatLng
from app.schemas.platform import RoadDetail

ROAD_SQL = text(
    "SELECT r.id, r.name, r.ref, r.road_class, r.highway, r.length_m::float AS length_m, s.source_name, s.source_url, s.collection_date, "
    "ST_Y(ST_Centroid(r.geometry)) AS lat, ST_X(ST_Centroid(r.geometry)) AS lng, "
    "coalesce((SELECT array_agg(DISTINCT c.commune_name ORDER BY c.commune_name) FROM communes c WHERE ST_Intersects(c.geometry, r.geometry)), ARRAY[]::text[]) AS communes "
    "FROM roads r JOIN data_sources s ON s.id = r.source_id WHERE r.id = :id"
)


def get_road(db: Session, road_id: int) -> RoadDetail | None:
    row = db.execute(ROAD_SQL, {"id": road_id}).one_or_none()
    if row is None:
        return None
    return RoadDetail(
        id=row.id,
        name=row.name,
        ref=row.ref,
        road_class=row.road_class,
        highway=row.highway,
        length_m=row.length_m,
        communes=list(row.communes),
        source_name=row.source_name,
        source_url=row.source_url,
        source_date=row.collection_date,
        centroid=LatLng(lat=row.lat, lng=row.lng),
    )
