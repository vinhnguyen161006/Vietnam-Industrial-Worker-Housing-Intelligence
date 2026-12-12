from collections.abc import Mapping, Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Indicator:
    key: str
    label: str
    unit: str


INDICATORS: tuple[Indicator, ...] = (
    Indicator("population", "Population", "persons"),
    Indicator("population_density", "Population density", "persons/km²"),
)


def min_max(values: Sequence[float | None]) -> list[float | None]:
    present = [value for value in values if value is not None]
    if not present:
        return [None for _ in values]
    low, high = min(present), max(present)
    spread = high - low
    return [
        None if value is None else (0.0 if spread == 0 else (value - low) / spread * 100)
        for value in values
    ]


def composite(scores: Mapping[str, float | None], weights: Mapping[str, float]) -> float | None:
    if any(scores.get(key) is None for key in weights):
        return None
    return sum(weight * scores[key] for key, weight in weights.items())


def competition_ranks(scores: Sequence[float | None]) -> list[int | None]:
    return [
        None if score is None else 1 + sum(1 for other in scores if other is not None and other > score)
        for score in scores
    ]
