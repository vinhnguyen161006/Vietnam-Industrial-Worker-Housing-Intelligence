from collections import Counter
from math import cos, hypot, radians

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.schemas.platform import ChainValidation, GapValidation, GapWeights, TopShares
from app.services.spatial_service import rank_communes, target_counts
from app.services.stats_service import commune_stats
from app.taxonomy import CHAINS

METRES_PER_DEGREE = 111320
DUPLICATE_METRES = 100
STORES_SQL = text(
    "SELECT ST_Y(geometry) AS lat, ST_X(geometry) AS lng, commune_code FROM pois "
    "WHERE commune_code IS NOT NULL AND lower(name) ~ :pattern ORDER BY id"
)
NO_COMPETITION = GapWeights(population=0.57, accessibility=0.43, competition=0)
NOTES = [
    "The model without competition keeps the ratio of the two other weights.",
    "Stores of the tested chain are left out of the competition input, otherwise the test would be circular.",
    "Points of one chain closer than 100 m are counted as one store.",
    "Map coverage is better where more people live, which favours the population baselines.",
]


def dedupe_points(points: list[tuple[float, float, str]], metres: float = DUPLICATE_METRES) -> list[tuple[float, float, str]]:
    kept: list[tuple[float, float, str]] = []
    for lat, lng, code in points:
        scale = cos(radians(lat))
        if all(hypot(lat - other[0], (lng - other[1]) * scale) * METRES_PER_DEGREE > metres for other in kept):
            kept.append((lat, lng, code))
    return kept


def top_share(scores: dict[str, float], stores: dict[str, int], k: int) -> float | None:
    total = sum(stores.values())
    if total == 0:
        return None
    best = sorted(scores, key=lambda code: (-scores[code], code))[:k]
    return round(sum(stores.get(code, 0) for code in best) / total, 4)


def validate(db: Session) -> GapValidation:
    items = commune_stats(db)
    weights = GapWeights()
    density = {item.commune_code: item.density or 0.0 for item in items}
    population = {item.commune_code: float(item.population or 0) for item in items}
    chains = []
    for code, label, pattern, group in CHAINS:
        points = dedupe_points([(row.lat, row.lng, row.commune_code) for row in db.execute(STORES_SQL, {"pattern": pattern})])
        stores = Counter(commune for _, _, commune in points)
        rows = rank_communes(items, target_counts(db, [group], exclude=pattern), weights)
        model = {row.commune_code: row.score for row in rows}
        demand_only = {row.commune_code: row.score for row in rank_communes(items, {}, NO_COMPETITION)}

        def shares(k: int) -> TopShares:
            return TopShares(
                model=top_share(model, stores, k),
                no_competition=top_share(demand_only, stores, k),
                density=top_share(density, stores, k),
                population=top_share(population, stores, k),
                random=round(k / len(items), 4),
            )

        chains.append(
            ChainValidation(code=code, label=label, target_group=group, stores=len(points), communes=len(stores), top10=shares(10), top20=shares(20))
        )
    return GapValidation(weights=weights, chains=chains, notes=NOTES)
