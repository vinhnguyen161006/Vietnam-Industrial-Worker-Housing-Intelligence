import json
from statistics import quantiles

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.common import LatLng
from app.schemas.platform import (
    BufferCommune,
    BufferPoint,
    BufferRequest,
    BufferResponse,
    DensityRequest,
    DensityResponse,
    DensityRow,
    MarketGapRequest,
    MarketGapResponse,
    MarketGapRow,
)
from app.services.market_gap import gap_scores
from app.services.stats_service import commune_stats

CENTER_SQL = {
    "poi_id": "SELECT ST_Y(geometry) AS lat, ST_X(geometry) AS lng FROM pois WHERE id = :value",
    "company_id": "SELECT ST_Y(geometry) AS lat, ST_X(geometry) AS lng FROM companies WHERE id = :value",
    "park_code": "SELECT ST_Y(location) AS lat, ST_X(location) AS lng FROM industrial_parks WHERE park_code = :value",
}
BUFFER_POLYGON_SQL = text(
    "SELECT ST_AsGeoJSON(ST_Buffer(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius)::geometry, 6) AS polygon, "
    "ST_Contains((SELECT geometry FROM provinces WHERE province_code = :province), ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)) AS inside"
)
BUFFER_POIS_SQL = text(
    "SELECT id, name, category AS grp, ST_Y(geometry) AS lat, ST_X(geometry) AS lng, "
    "round(ST_Distance(geometry::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography))::int AS distance "
    "FROM pois WHERE ST_DWithin(geometry::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius) ORDER BY distance, id"
)
BUFFER_COMPANIES_SQL = text(
    "SELECT id, name, industry_code AS grp, ST_Y(geometry) AS lat, ST_X(geometry) AS lng, "
    "round(ST_Distance(geometry::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography))::int AS distance "
    "FROM companies WHERE ST_DWithin(geometry::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius) ORDER BY distance, id"
)
BUFFER_COMMUNES_SQL = text(
    "WITH buffer AS (SELECT ST_Buffer(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius)::geometry AS geom) "
    "SELECT c.commune_code, c.commune_name, c.population, "
    "ST_Area(ST_Intersection(c.geometry, buffer.geom)::geography) / NULLIF(ST_Area(c.geometry::geography), 0) AS share "
    "FROM communes c, buffer WHERE c.province_code = :province AND ST_Intersects(c.geometry, buffer.geom) ORDER BY share DESC"
)
POI_LIST_LIMIT = 1000
SUBTYPE_COUNTS_SQL = text(
    "SELECT commune_code, count(*) AS total FROM pois WHERE commune_code IS NOT NULL AND subtype = ANY(:subtypes) GROUP BY commune_code"
)
MARKET_GAP_METHOD = (
    "Each input is min-max scaled to 0-100 across the communes. Population is the density per km2, accessibility is the km of national, "
    "provincial and inter-commune road per km2, competition is the number of existing target points of interest per 10,000 people and is inverted. "
    "The score is the weighted sum. A screening score, not a revenue forecast."
)
DENSITY_UNITS = {"population": "people/km2", "poi": "points/km2", "business": "companies/km2"}


class CenterNotFound(LookupError):
    pass


class OutsideProvince(ValueError):
    pass


def resolve_center(db: Session, request: BufferRequest) -> tuple[float, float]:
    center = request.center
    if center.point is not None:
        return center.point.lat, center.point.lng
    key, value = next((name, getattr(center, name)) for name in CENTER_SQL if getattr(center, name) is not None)
    row = db.execute(text(CENTER_SQL[key]), {"value": value}).one_or_none()
    if row is None:
        raise CenterNotFound(f"{key} {value} not found")
    return row.lat, row.lng


def buffer_analysis(db: Session, request: BufferRequest) -> BufferResponse:
    lat, lng = resolve_center(db, request)
    radius = request.radius_km * 1000
    params = {"lat": lat, "lng": lng, "radius": radius, "province": get_settings().focus_province}
    polygon_row = db.execute(BUFFER_POLYGON_SQL, params).one()
    if not polygon_row.inside:
        raise OutsideProvince("The centre must lie inside the focus province")
    pois = db.execute(BUFFER_POIS_SQL, params).all()
    companies = db.execute(BUFFER_COMPANIES_SQL, params).all()
    communes = []
    for row in db.execute(BUFFER_COMMUNES_SQL, params):
        share = float(row.share or 0)
        communes.append(
            BufferCommune(
                commune_code=row.commune_code,
                commune_name=row.commune_name,
                area_share=round(share, 4),
                estimated_population=round(row.population * share) if row.population is not None else None,
            )
        )
    known = [commune.estimated_population for commune in communes if commune.estimated_population is not None]
    poi_groups: dict[str, int] = {}
    for row in pois:
        poi_groups[row.grp] = poi_groups.get(row.grp, 0) + 1
    industries: dict[str, int] = {}
    for row in companies:
        industries[row.grp] = industries.get(row.grp, 0) + 1

    def point(row) -> BufferPoint:
        return BufferPoint(id=row.id, name=row.name, group=row.grp, point=LatLng(lat=row.lat, lng=row.lng), distance_m=row.distance)

    return BufferResponse(
        center=LatLng(lat=lat, lng=lng),
        radius_km=request.radius_km,
        polygon=json.loads(polygon_row.polygon),
        poi_total=len(pois),
        poi_groups=poi_groups,
        company_total=len(companies),
        company_industries=industries,
        pois=[point(row) for row in pois[:POI_LIST_LIMIT]],
        companies=[point(row) for row in companies[:POI_LIST_LIMIT]],
        communes=communes,
        estimated_population=sum(known) if known else None,
        population_method="area_weighted",
        notes=[
            "Population is allocated by the share of each commune area inside the buffer, assuming people are spread evenly.",
            "Counts include every point whose distance to the centre is at most the radius.",
        ],
    )


def class_breaks(values: list[float], classes: int = 5) -> list[float]:
    present = sorted(value for value in values if value is not None)
    if len(present) < classes:
        return present
    return [round(value, 3) for value in quantiles(present, n=classes)]


def density_analysis(db: Session, request: DensityRequest) -> DensityResponse:
    items = commune_stats(db, poi_group=request.group, industry=request.industry)
    rows = []
    for item in items:
        if request.metric == "population":
            value, count = item.density, item.population or 0
        elif request.metric == "poi":
            count = item.poi_total
            value = round(count / item.area_km2, 3) if item.area_km2 > 0 else 0.0
        else:
            count = item.company_total
            value = item.companies_per_km2
        if value is None:
            continue
        rows.append(DensityRow(commune_code=item.commune_code, commune_name=item.commune_name, value=float(value), density=item.density, count=count))
    return DensityResponse(
        metric=request.metric,
        unit=DENSITY_UNITS[request.metric],
        breaks=class_breaks([row.value for row in rows]),
        rows=sorted(rows, key=lambda row: -row.value),
    )


def market_gap(db: Session, request: MarketGapRequest) -> MarketGapResponse:
    items = commune_stats(db)
    existing = {row.commune_code: row.total for row in db.execute(SUBTYPE_COUNTS_SQL, {"subtypes": request.target_subtypes})}
    accessibility = []
    per_10k: list[float | None] = []
    for item in items:
        road_km = sum(item.road_km.get(name, 0.0) for name in ("national", "provincial", "inter_commune"))
        accessibility.append(road_km / item.area_km2 if item.area_km2 > 0 else 0.0)
        per_10k.append(existing.get(item.commune_code, 0) / item.population * 10000 if item.population else None)
    weights = request.weights
    scored = gap_scores([item.density for item in items], accessibility, per_10k, (weights.population, weights.accessibility, weights.competition))
    rows = sorted(
        (
            (score, item, access, ratio, parts)
            for (score, *parts), item, access, ratio in zip(scored, items, accessibility, per_10k, strict=True)
        ),
        key=lambda entry: (-entry[0], entry[1].commune_code),
    )
    result = [
        MarketGapRow(
            rank=position + 1,
            commune_code=item.commune_code,
            commune_name=item.commune_name,
            score=score,
            population_density=item.density,
            road_km_per_km2=round(access, 3),
            existing_per_10k=round(ratio, 3) if ratio is not None else None,
            existing=existing.get(item.commune_code, 0),
            population_score=parts[0],
            accessibility_score=parts[1],
            competition_score=parts[2],
        )
        for position, (score, item, access, ratio, parts) in enumerate(rows)
    ]
    return MarketGapResponse(target_subtypes=request.target_subtypes, weights=weights, rows=result, method=MARKET_GAP_METHOD)
