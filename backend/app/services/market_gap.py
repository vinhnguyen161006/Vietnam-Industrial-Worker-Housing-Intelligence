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
