from dataclasses import dataclass

MIN_POIS = 100
STABILITY_TOP = 5
STABILITY_FACTORS = (0.8, 1.2)

Triple = tuple[float, float, float]


@dataclass
class Stability:
    top_count: int
    scenarios: int
    best_rank: int
    worst_rank: int


def is_insufficient(population: int | None, poi_total: int) -> bool:
    return population is None or poi_total < MIN_POIS


def min_max(values: list[float | None]) -> list[float | None]:
    present = [value for value in values if value is not None]
    if not present:
        return [None for _ in values]
    low, high = min(present), max(present)
    if high == low:
        return [0.0 if value is not None else None for value in values]
    return [None if value is None else round((value - low) / (high - low) * 100, 2) for value in values]


def gap_scores(
    densities: list[float | None],
    accessibility: list[float],
    competition: list[float | None],
    weights: tuple[float, float, float],
) -> list[tuple[float, float, float, float]]:
    population = [value or 0.0 for value in min_max(densities)]
    access = [value or 0.0 for value in min_max(list(accessibility))]
    competition_scaled = [0.0 if value is None else round(100 - value, 2) for value in min_max(competition)]
    wp, wa, wc = weights
    return [
        (round(p * wp + a * wa + c * wc, 2), p, a, c)
        for p, a, c in zip(population, access, competition_scaled, strict=True)
    ]


def weight_scenarios(weights: Triple) -> list[Triple]:
    scenarios = [weights]
    for index in range(len(weights)):
        for factor in STABILITY_FACTORS:
            changed = [value * factor if position == index else value for position, value in enumerate(weights)]
            total = sum(changed)
            scenarios.append((changed[0] / total, changed[1] / total, changed[2] / total))
    return scenarios


def rank_stability(parts: list[Triple], weights: Triple, codes: list[str], top_n: int = STABILITY_TOP) -> list[Stability]:
    ranks: list[list[int]] = [[] for _ in parts]
    for scenario in weight_scenarios(weights):
        scores = [round(sum(value * weight for value, weight in zip(part, scenario, strict=True)), 2) for part in parts]
        for rank, index in enumerate(sorted(range(len(parts)), key=lambda item: (-scores[item], codes[item])), 1):
            ranks[index].append(rank)
    return [Stability(sum(rank <= top_n for rank in row), len(row), min(row), max(row)) for row in ranks]
