from sqlalchemy import text
from sqlalchemy.orm import Session

ROAD_TILE_SQL = text(
    """
    WITH bounds AS (
        SELECT ST_TileEnvelope(:z, :x, :y) AS tile
    ),
    mvt AS (
        SELECT r.id, r.name, r.road_class,
               ST_AsMVTGeom(ST_Transform(r.geometry, 3857), bounds.tile, 4096, 64, true) AS geom
        FROM roads r, bounds
        WHERE r.geometry && ST_Transform(bounds.tile, 4326)
          AND r.road_class = ANY(:classes)
    )
    SELECT ST_AsMVT(mvt.*, 'roads', 4096, 'geom', 'id') FROM mvt WHERE geom IS NOT NULL
    """
)

CLASSES_BY_ZOOM = (
    (10, ["national"]),
    (12, ["national", "provincial"]),
    (13, ["national", "provincial", "inter_commune"]),
    (14, ["national", "provincial", "inter_commune", "local"]),
)
ALL_CLASSES = ["national", "provincial", "inter_commune", "local", "alley"]


def classes_for_zoom(zoom: int) -> list[str]:
    for limit, classes in CLASSES_BY_ZOOM:
        if zoom < limit:
            return classes
    return ALL_CLASSES


def road_tile(db: Session, z: int, x: int, y: int) -> bytes:
    value = db.execute(ROAD_TILE_SQL, {"z": z, "x": x, "y": y, "classes": classes_for_zoom(z)}).scalar()
    return bytes(value) if value else b""
