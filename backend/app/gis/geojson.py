from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

PROVINCE_FEATURE_COLLECTION_SQL = """
WITH latest AS (
    SELECT DISTINCT ON (province_code) province_code, population, population_density
    FROM population_statistics
    ORDER BY province_code, statistical_year DESC, source_id DESC
)
SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(features.feature ORDER BY features.code), '[]'::json)
) AS collection
FROM (
    SELECT
        p.province_code AS code,
        json_build_object(
            'type', 'Feature',
            'properties', json_build_object(
                'province_code', p.province_code,
                'province_name', p.province_name,
                'province_name_en', p.province_name_en,
                'unit_type', p.unit_type,
                'population', l.population,
                'population_density', l.population_density,
                'label_point', json_build_object(
                    'lat', ST_Y(ST_PointOnSurface(p.geometry)),
                    'lng', ST_X(ST_PointOnSurface(p.geometry))
                )
            ),
            'geometry', CAST(
                ST_AsGeoJSON(
                    ST_SimplifyPreserveTopology(p.geometry, CAST(:tolerance AS double precision)),
                    CAST(:precision AS integer)
                ) AS json
            )
        ) AS feature
    FROM provinces p
    LEFT JOIN latest l ON l.province_code = p.province_code
) AS features
"""


def province_feature_collection(db: Session, tolerance: float, precision: int) -> dict[str, Any]:
    return db.execute(
        text(PROVINCE_FEATURE_COLLECTION_SQL),
        {"tolerance": tolerance, "precision": precision},
    ).scalar_one()


COMMUNE_FEATURE_COLLECTION_SQL = """
SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(features.feature ORDER BY features.code), '[]'::json),
    'outline', CASE WHEN CAST(:outline AS boolean) THEN (
        SELECT CAST(
            ST_AsGeoJSON(ST_Collect(ST_MakePolygon(ST_ExteriorRing(parts.geom))), CAST(:precision AS integer)) AS json
        )
        FROM (
            SELECT (ST_Dump(ST_UnaryUnion(ST_Collect(
                ST_SimplifyPreserveTopology(o.geometry, CAST(:tolerance AS double precision))
            )))).geom AS geom
            FROM communes o
            WHERE o.province_code = :province
        ) AS parts
        WHERE ST_GeometryType(parts.geom) = 'ST_Polygon'
    ) END
) AS collection
FROM (
    SELECT
        c.commune_code AS code,
        json_build_object(
            'type', 'Feature',
            'properties', json_build_object(
                'commune_code', c.commune_code,
                'commune_name', c.commune_name,
                'unit_type', c.unit_type,
                'province_code', c.province_code,
                'population', c.population,
                'population_density', CASE
                    WHEN c.population IS NULL THEN NULL
                    ELSE c.population::float8 / c.gis_area_km2::float8
                END
            ),
            'geometry', CAST(
                ST_AsGeoJSON(
                    ST_SimplifyPreserveTopology(c.geometry, CAST(:tolerance AS double precision)),
                    CAST(:precision AS integer)
                ) AS json
            )
        ) AS feature
    FROM communes c
    WHERE c.province_code = :province
) AS features
"""


def commune_feature_collection(
    db: Session, province: str, tolerance: float, precision: int, outline: bool = True
) -> dict[str, Any]:
    collection = db.execute(
        text(COMMUNE_FEATURE_COLLECTION_SQL),
        {"province": province, "tolerance": tolerance, "precision": precision, "outline": outline},
    ).scalar_one()
    if not outline:
        collection.pop("outline", None)
    return collection


POINT_FEATURE_COLLECTION_SQL = """
SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(features.feature ORDER BY features.code), '[]'::json)
) AS collection
FROM (
    SELECT
        t.{code_column} AS code,
        json_build_object(
            'type', 'Feature',
            'properties', {properties},
            'geometry', CAST(ST_AsGeoJSON(t.location, 6) AS json)
        ) AS feature
    FROM {table} t
    WHERE t.province_code = :province
) AS features
"""

STATUS_SQL = "(SELECT s.data_status FROM data_sources s WHERE s.id = t.source_id)"

PARK_PROPERTIES = (
    "json_build_object('park_code', t.park_code, 'name', t.name, 'province_code', t.province_code, "
    "'status', t.status, 'area_ha', t.area_ha::float8, 'occupancy', t.occupancy::float8, "
    "'notes', t.notes, 'confidence_level', t.confidence_level, 'data_status', {status})"
)
HOUSING_PROPERTIES = (
    "json_build_object('project_code', t.project_code, 'name', t.name, 'province_code', t.province_code, "
    "'commune_code', t.commune_code, 'units', t.units, 'status', t.status, "
    "'rent_vnd_month', t.rent_vnd_month, 'confidence_level', t.confidence_level, 'data_status', {status})"
)


def park_feature_collection(db: Session, province: str) -> dict[str, Any]:
    sql = POINT_FEATURE_COLLECTION_SQL.format(
        code_column="park_code", properties=PARK_PROPERTIES.format(status=STATUS_SQL), table="industrial_parks"
    )
    return db.execute(text(sql), {"province": province}).scalar_one()


def housing_feature_collection(db: Session, province: str) -> dict[str, Any]:
    sql = POINT_FEATURE_COLLECTION_SQL.format(
        code_column="project_code", properties=HOUSING_PROPERTIES.format(status=STATUS_SQL), table="housing_projects"
    )
    return db.execute(text(sql), {"province": province}).scalar_one()


BBOX_SQL = "(CAST(:min_x AS float8) IS NULL OR ST_Intersects({alias}.geometry, ST_MakeEnvelope(:min_x, :min_y, :max_x, :max_y, 4326)))"

POI_FEATURE_COLLECTION_SQL = """
SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(features.feature ORDER BY features.id), '[]'::json)
) AS collection
FROM (
    SELECT
        p.id,
        json_build_object(
            'type', 'Feature',
            'properties', json_build_object('id', p.id, 'name', p.name, 'category', p.category, 'subtype', p.subtype, 'commune_code', p.commune_code),
            'geometry', CAST(ST_AsGeoJSON(p.geometry, 6) AS json)
        ) AS feature
    FROM pois p
    WHERE (CAST(:category AS text) IS NULL OR p.category = CAST(:category AS text))
      AND (CAST(:commune AS text) IS NULL OR p.commune_code = CAST(:commune AS text))
      AND """ + BBOX_SQL.format(alias="p") + """
) AS features
"""


def bbox_params(bbox: tuple[float, float, float, float] | None) -> dict[str, float | None]:
    keys = ("min_x", "min_y", "max_x", "max_y")
    return dict(zip(keys, bbox)) if bbox else dict.fromkeys(keys)


def poi_feature_collection(db: Session, category: str | None, commune: str | None = None, bbox=None) -> dict[str, Any]:
    return db.execute(text(POI_FEATURE_COLLECTION_SQL), {"category": category, "commune": commune, **bbox_params(bbox)}).scalar_one()


COMPANY_FEATURE_COLLECTION_SQL = """
SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(features.feature ORDER BY features.id), '[]'::json)
) AS collection
FROM (
    SELECT
        c.id,
        json_build_object(
            'type', 'Feature',
            'properties', json_build_object(
                'id', c.id, 'name', c.name, 'industry', c.industry, 'industry_code', c.industry_code, 'park_code', c.park_code,
                'commune_code', c.commune_code, 'origin', c.origin, 'location_type', c.location_type, 'location_precision', c.location_precision
            ),
            'geometry', CAST(ST_AsGeoJSON(c.geometry, 6) AS json)
        ) AS feature
    FROM companies c
    WHERE (CAST(:industry AS text) IS NULL OR c.industry_code = CAST(:industry AS text))
      AND (CAST(:commune AS text) IS NULL OR c.commune_code = CAST(:commune AS text))
      AND (CAST(:location_type AS text) IS NULL OR c.location_type = CAST(:location_type AS text))
      AND """ + BBOX_SQL.format(alias="c") + """
) AS features
"""


def company_feature_collection(db: Session, industry: str | None = None, commune: str | None = None, location_type: str | None = None, bbox=None) -> dict[str, Any]:
    params = {"industry": industry, "commune": commune, "location_type": location_type, **bbox_params(bbox)}
    return db.execute(text(COMPANY_FEATURE_COLLECTION_SQL), params).scalar_one()
