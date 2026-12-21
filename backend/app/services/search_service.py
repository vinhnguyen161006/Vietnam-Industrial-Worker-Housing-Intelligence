from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.common import LatLng
from app.schemas.platform import SearchItem, SearchType

PER_TYPE = 8
QUERIES = {
    "commune": (
        "SELECT commune_code AS id, commune_name AS name, unit_type AS subtitle, "
        "ST_Y(ST_PointOnSurface(geometry)) AS lat, ST_X(ST_PointOnSurface(geometry)) AS lng "
        "FROM communes WHERE province_code = :province AND (unaccent(commune_name) ILIKE unaccent(:pattern) OR commune_code ILIKE :raw) "
        "ORDER BY (unaccent(commune_name) ILIKE unaccent(:prefix)) DESC, commune_name LIMIT :limit"
    ),
    "poi": (
        "SELECT p.id::text AS id, p.name AS name, coalesce(c.commune_name, '') AS subtitle, ST_Y(p.geometry) AS lat, ST_X(p.geometry) AS lng "
        "FROM pois p LEFT JOIN communes c ON c.commune_code = p.commune_code "
        "WHERE p.name IS NOT NULL AND unaccent(p.name) ILIKE unaccent(:pattern) "
        "ORDER BY (unaccent(p.name) ILIKE unaccent(:prefix)) DESC, length(p.name), p.id LIMIT :limit"
    ),
    "company": (
        "SELECT k.id::text AS id, k.name AS name, coalesce(c.commune_name, '') AS subtitle, ST_Y(k.geometry) AS lat, ST_X(k.geometry) AS lng "
        "FROM companies k LEFT JOIN communes c ON c.commune_code = k.commune_code "
        "WHERE unaccent(k.name) ILIKE unaccent(:pattern) "
        "ORDER BY (unaccent(k.name) ILIKE unaccent(:prefix)) DESC, length(k.name), k.id LIMIT :limit"
    ),
    "road": (
        "SELECT min(id)::text AS id, name, '' AS subtitle, ST_Y(ST_Centroid(ST_Collect(geometry))) AS lat, ST_X(ST_Centroid(ST_Collect(geometry))) AS lng "
        "FROM roads WHERE name IS NOT NULL AND unaccent(name) ILIKE unaccent(:pattern) GROUP BY name "
        "ORDER BY (unaccent(name) ILIKE unaccent(:prefix)) DESC, length(name), name LIMIT :limit"
    ),
}


def escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def search(db: Session, query: str, types: list[SearchType]) -> list[SearchItem]:
    escaped = escape_like(query)
    params = {
        "pattern": f"%{escaped}%",
        "prefix": f"{escaped}%",
        "raw": f"%{escaped}%",
        "limit": PER_TYPE,
        "province": get_settings().focus_province,
    }
    items = []
    for kind in types:
        for row in db.execute(text(QUERIES[kind]), params):
            items.append(
                SearchItem(
                    type=kind,
                    id=row.id,
                    name=row.name,
                    subtitle=row.subtitle or None,
                    point=LatLng(lat=row.lat, lng=row.lng) if row.lat is not None else None,
                )
            )
    return items
