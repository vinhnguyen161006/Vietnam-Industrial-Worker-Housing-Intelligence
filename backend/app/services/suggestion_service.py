from math import cos, hypot, radians

import numpy as np
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import Commune
from app.schemas.common import LatLng
from app.schemas.platform import GapWeights, SuggestedSite, SuggestionResponse
from app.services.market_gap import MIN_POIS, gap_scores
from app.services.spatial_service import TARGET_CONDITION, target_params

REACH_METRES = 400
STEP_METRES = 150
MIN_NEARBY = 10
MAX_SITES = 5
METRES_PER_DEGREE = 111320
ATTRACTORS = ("education", "healthcare", "transportation", "financial", "public_services")
CANDIDATES_SQL = text(
    "WITH points AS (SELECT r.name, r.road_class, "
    "(ST_Dump(ST_LineInterpolatePoints(r.geometry, LEAST(0.5, :step / GREATEST(r.length_m, 1))))).geom AS geom "
    "FROM roads r WHERE r.commune_code = :commune AND r.road_class <> 'alley' AND r.highway NOT IN ('motorway', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link')), "
    "spots AS MATERIALIZED (SELECT DISTINCT ON (ST_SnapToGrid(p.geom, :step / 111320.0)) p.name, p.road_class, p.geom FROM points p "
    "JOIN communes c ON c.commune_code = :commune AND ST_Contains(c.geometry, p.geom) "
    "ORDER BY ST_SnapToGrid(p.geom, :step / 111320.0), array_position(ARRAY['national', 'provincial', 'inter_commune', 'local'], p.road_class::text), p.name NULLS LAST, p.geom) "
    "SELECT s.name, s.road_class, ST_Y(s.geom) AS lat, ST_X(s.geom) AS lng, "
    "(SELECT ST_Distance(m.geometry::geography, s.geom::geography) FROM (SELECT r.geometry FROM roads r "
    "WHERE r.road_class IN ('national', 'provincial', 'inter_commune') ORDER BY r.geometry <-> s.geom LIMIT 1) m) AS road_m "
    "FROM spots s ORDER BY lat, lng"
)
NEARBY_SQL = text(
    f"SELECT ST_Y(geometry) AS lat, ST_X(geometry) AS lng, 1 AS place, (category = ANY(:attractors))::int AS attractor, COALESCE({TARGET_CONDITION}, false)::int AS rival, 0 AS company "
    "FROM pois WHERE ST_DWithin(geometry, (SELECT geometry FROM communes WHERE commune_code = :commune), :degrees) "
    "UNION ALL SELECT ST_Y(geometry), ST_X(geometry), 0, 0, 0, 1 FROM companies "
    "WHERE location_precision <> 'park' AND ST_DWithin(geometry, (SELECT geometry FROM communes WHERE commune_code = :commune), :degrees)"
)
NOTES = [
    "Candidates are points every 150 m along the roads of the commune, without alleys and motorways.",
    "Score inputs within 400 m: schools, health, transport, finance and public service points plus companies with their own location (companies placed at their park are left out); distance to the nearest inter-commune or larger road; points of the chosen group (inverted).",
    "Places with fewer than 10 points of interest within 400 m are left out, because the data there is too thin.",
    "Scores compare places inside one commune only. A screening score, not a revenue forecast.",
]


class CommuneNotFound(LookupError):
    pass


def spread_out(points: list[tuple[float, float]], metres: float, limit: int) -> list[int]:
    kept: list[int] = []
    for index, (lat, lng) in enumerate(points):
        if len(kept) == limit:
            break
        scale = cos(radians(lat))
        if all(hypot(lat - points[other][0], (lng - points[other][1]) * scale) * METRES_PER_DEGREE >= metres for other in kept):
            kept.append(index)
    return kept


def count_nearby(spots: np.ndarray, places: np.ndarray, flags: np.ndarray, metres: float) -> np.ndarray:
    if len(spots) == 0 or len(places) == 0:
        return np.zeros((len(spots), flags.shape[1]), dtype=int)
    scale = np.array([1.0, cos(radians(float(spots[:, 0].mean())))]) * METRES_PER_DEGREE
    counts = []
    for spot in spots:
        offset = (places - spot) * scale
        counts.append(flags[(offset**2).sum(axis=1) <= metres**2].sum(axis=0))
    return np.array(counts)


def suggest_sites(db: Session, commune_code: str, group: str) -> SuggestionResponse:
    commune = db.query(Commune).filter(Commune.commune_code == commune_code).one_or_none()
    if commune is None:
        raise CommuneNotFound(f"Commune {commune_code} not found")
    total = db.execute(text("SELECT count(*) FROM pois WHERE commune_code = :commune"), {"commune": commune_code}).scalar_one()
    insufficient = total < MIN_POIS
    rows, counts = [], np.zeros((0, 4), dtype=int)
    if not insufficient:
        parameters = {
            **target_params([group]),
            "commune": commune_code,
            "attractors": list(ATTRACTORS),
            "step": STEP_METRES,
            "degrees": REACH_METRES / 105000,
        }
        spots = db.execute(CANDIDATES_SQL, parameters).all()
        nearby = np.array(db.execute(NEARBY_SQL, parameters).all(), dtype=float).reshape(-1, 6)
        counts = count_nearby(np.array([[spot.lat, spot.lng] for spot in spots]).reshape(-1, 2), nearby[:, :2], nearby[:, 2:].astype(int), REACH_METRES)
        kept = np.flatnonzero(counts[:, 0] >= MIN_NEARBY)
        rows, counts = [spots[index] for index in kept], counts[kept]
    weights = GapWeights()
    scored = gap_scores(
        [float(attractors + companies) for _, attractors, _, companies in counts],
        [-row.road_m for row in rows],
        [float(rivals) for _, _, rivals, _ in counts],
        (weights.population, weights.accessibility, weights.competition),
    )
    order = sorted(range(len(rows)), key=lambda index: (-scored[index][0], rows[index].lat, rows[index].lng))
    chosen = [order[position] for position in spread_out([(rows[index].lat, rows[index].lng) for index in order], REACH_METRES, MAX_SITES)]
    return SuggestionResponse(
        commune_code=commune_code,
        commune_name=commune.commune_name,
        group=group,
        reach_m=REACH_METRES,
        weights=weights,
        candidates=len(rows),
        insufficient=insufficient,
        sites=[
            SuggestedSite(
                rank=rank,
                point=LatLng(lat=rows[index].lat, lng=rows[index].lng),
                road_name=rows[index].name,
                road_class=rows[index].road_class,
                score=scored[index][0],
                demand_score=scored[index][1],
                accessibility_score=scored[index][2],
                competition_score=scored[index][3],
                attractors=counts[index][1],
                companies=counts[index][3],
                existing=counts[index][2],
                poi_total=counts[index][0],
                road_m=round(rows[index].road_m),
            )
            for rank, index in enumerate(chosen, 1)
        ],
        notes=NOTES,
    )
