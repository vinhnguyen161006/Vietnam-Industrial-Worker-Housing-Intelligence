import json
from statistics import quantiles

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.schemas.analytics import CommuneStats
from app.schemas.common import LatLng
from app.schemas.platform import (
    BufferCommune,
    BufferPoint,
    BufferRequest,
    BufferResponse,
    DensityRequest,
    DensityResponse,
    DensityRow,
    GapWeights,
    InsufficientCommune,
    IsochroneRequest,
    MarketGapRequest,
    MarketGapResponse,
    MarketGapRow,
    TargetGroupItem,
)
from app.services.market_gap import MIN_POIS, gap_scores, is_insufficient, rank_stability
from app.services.stats_service import commune_stats
from app.taxonomy import CHAINS, TARGET_GROUPS

CENTER_SQL = {
    "poi_id": "SELECT ST_Y(geometry) AS lat, ST_X(geometry) AS lng FROM pois WHERE id = :value",
    "company_id": "SELECT ST_Y(geometry) AS lat, ST_X(geometry) AS lng FROM companies WHERE id = :value",
    "park_code": "SELECT ST_Y(location) AS lat, ST_X(location) AS lng FROM industrial_parks WHERE park_code = :value",
}
BUFFER_POLYGON_SQL = text(
    "SELECT ST_AsGeoJSON(ST_Buffer(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius)::geometry, 6) AS polygon, "
    "ST_Contains((SELECT geometry FROM provinces WHERE province_code = :province), ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)) AS inside"
)
CENTER_COMMUNE_SQL = text(
    "SELECT commune_code FROM communes WHERE province_code = :province AND ST_Intersects(geometry, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)) ORDER BY commune_code LIMIT 1"
)
NEAR_ROAD_SQL = text(
    "SELECT name FROM roads WHERE name IS NOT NULL AND ST_DWithin(geometry, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326), 0.003) "
    "ORDER BY geometry <-> ST_SetSRID(ST_MakePoint(:lng, :lat), 4326) LIMIT 1"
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
TARGET_CONDITION = "(subtype = ANY(:subtypes) OR lower(name) ~ ANY(CAST(:patterns AS text[])))"
TARGET_COUNTS_SQL = text(
    f"SELECT commune_code, count(*) AS total FROM pois WHERE commune_code IS NOT NULL AND {TARGET_CONDITION} "
    "AND (CAST(:exclude AS text) IS NULL OR name IS NULL OR lower(name) !~ CAST(:exclude AS text)) GROUP BY commune_code"
)
MARKET_GAP_METHOD = (
    "Each input is min-max scaled to 0-100 across the communes with enough data (a population and at least 100 points of interest). The customer input is the population density per km2, or the companies, education points or transport points per km2 for workers, students and travellers. Accessibility is the km of national, "
    "provincial and inter-commune road per km2, competition is the number of existing target points of interest per 10,000 people and is inverted. "
    "The score is the weighted sum. A screening score, not a revenue forecast."
)
DENSITY_UNITS = {"population": "people/km2", "poi": "points/km2", "business": "companies/km2"}


class CenterNotFound(LookupError):
    pass


class OutsideProvince(ValueError):
    pass


def resolve_center(db: Session, request: BufferRequest | IsochroneRequest) -> tuple[float, float]:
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
        center_commune=db.execute(CENTER_COMMUNE_SQL, params).scalar(),
        near_road=db.execute(NEAR_ROAD_SQL, params).scalar(),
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


def target_params(groups: list[str], exclude: str | None = None) -> dict:
    return {
        "subtypes": [subtype for code, _, subtypes in TARGET_GROUPS if code in groups for subtype in subtypes],
        "patterns": [pattern for _, _, pattern, group in CHAINS if group in groups],
        "exclude": exclude,
    }


def target_counts(db: Session, groups: list[str], exclude: str | None = None) -> dict[str, int]:
    return {row.commune_code: row.total for row in db.execute(TARGET_COUNTS_SQL, target_params(groups, exclude))}


def list_target_groups(db: Session) -> list[TargetGroupItem]:
    return [TargetGroupItem(code=code, label=label, count=sum(target_counts(db, [code]).values())) for code, label, _ in TARGET_GROUPS]


def main_road_density(item: CommuneStats) -> float:
    road_km = sum(item.road_km.get(name, 0.0) for name in ("national", "provincial", "inter_commune"))
    return road_km / item.area_km2 if item.area_km2 > 0 else 0.0


def customer_value(item: CommuneStats, customer: str) -> float | None:
    if customer == "resident":
        return item.density
    counts = {"worker": item.company_total, "student": item.poi_counts.get("education", 0), "traveller": item.poi_counts.get("transportation", 0)}
    return round(counts[customer] / item.area_km2, 3) if item.area_km2 > 0 else 0.0


def rank_communes(items: list[CommuneStats], existing: dict[str, int], weights: GapWeights, customer: str = "resident") -> list[MarketGapRow]:
    ranked = [item for item in items if not is_insufficient(item.population, item.poi_total)]
    codes = [item.commune_code for item in ranked]
    accessibility = [main_road_density(item) for item in ranked]
    customers = [customer_value(item, customer) for item in ranked]
    per_10k = [existing.get(item.commune_code, 0) / item.population * 10000 if item.population else None for item in ranked]
    triple = (weights.population, weights.accessibility, weights.competition)
    scored = gap_scores(customers, accessibility, per_10k, triple)
    stability = rank_stability([(p, a, c) for _, p, a, c in scored], triple, codes)
    order = sorted(range(len(ranked)), key=lambda index: (-scored[index][0], codes[index]))
    rows = []
    for rank, index in enumerate(order, 1):
        item, (score, population, access, competition), steady = ranked[index], scored[index], stability[index]
        ratio = per_10k[index]
        rows.append(
            MarketGapRow(
                rank=rank,
                commune_code=item.commune_code,
                commune_name=item.commune_name,
                score=score,
                population_density=item.density,
                customer_value=customers[index],
                road_km_per_km2=round(accessibility[index], 3),
                existing_per_10k=round(ratio, 3) if ratio is not None else None,
                existing=existing.get(item.commune_code, 0),
                population_score=population,
                accessibility_score=access,
                competition_score=competition,
                top5_count=steady.top_count,
                scenarios=steady.scenarios,
                best_rank=steady.best_rank,
                worst_rank=steady.worst_rank,
            )
        )
    return rows


def market_gap(db: Session, request: MarketGapRequest) -> MarketGapResponse:
    items = commune_stats(db)
    insufficient = [
        InsufficientCommune(
            commune_code=item.commune_code,
            commune_name=item.commune_name,
            poi_total=item.poi_total,
            reason="no_population" if item.population is None else "few_pois",
        )
        for item in items
        if is_insufficient(item.population, item.poi_total)
    ]
    return MarketGapResponse(
        target_groups=request.target_groups,
        customer=request.customer,
        weights=request.weights,
        rows=rank_communes(items, target_counts(db, request.target_groups), request.weights, request.customer),
        insufficient=insufficient,
        min_pois=MIN_POIS,
        method=MARKET_GAP_METHOD,
    )
