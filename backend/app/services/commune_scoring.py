from dataclasses import dataclass, field

import numpy as np

CRITERIA = ["allocated_gap", "access", "labour_pool", "rent", "competition", "confidence"]
LOWER_IS_BETTER = {"competition"}
DEFAULT_WEIGHTS = {
    "allocated_gap": 0.30,
    "access": 0.15,
    "labour_pool": 0.20,
    "rent": 0.10,
    "competition": 0.15,
    "confidence": 0.10,
}
LEVEL_VALUE = {"A": 1.0, "B": 0.75, "C": 0.5, "D": 0.25}
LOWER_PERCENTILE = 5
UPPER_PERCENTILE = 95
NEUTRAL_SCORE = 50.0
SENSITIVITY_STEP = 0.10


@dataclass
class CommuneInput:
    commune_code: str
    raw: dict[str, float | None]
    levels: list[str] = field(default_factory=list)


@dataclass
class CriterionResult:
    criterion: str
    raw: float | None
    scaled: float | None
    weight: float
    contribution: float
    no_spread: bool
    missing: bool


@dataclass
class CommuneScore:
    commune_code: str
    score: float
    confidence: float
    rank: int
    criteria: list[CriterionResult]


def normalise_weights(weights: dict[str, float]) -> dict[str, float]:
    unknown = set(weights) - set(CRITERIA)
    if unknown:
        raise ValueError(f"unknown criteria: {sorted(unknown)}")
    merged = {name: float(weights.get(name, 0.0)) for name in CRITERIA}
    if any(value < 0 for value in merged.values()):
        raise ValueError("weights must not be negative")
    total = sum(merged.values())
    if total <= 0:
        raise ValueError("weights must have a positive sum")
    return {name: value / total for name, value in merged.items()}


def confidence_value(levels: list[str]) -> float:
    if not levels:
        return LEVEL_VALUE["D"]
    return sum(LEVEL_VALUE[level] for level in levels) / len(levels)


def scaling_bounds(values: list[float]) -> tuple[float, float]:
    low, high = np.percentile(values, [LOWER_PERCENTILE, UPPER_PERCENTILE])
    return float(low), float(high)


def scale(value: float, low: float, high: float, lower_is_better: bool) -> tuple[float, bool]:
    if high <= low:
        return NEUTRAL_SCORE, True
    scaled = min(max((value - low) / (high - low), 0.0), 1.0) * 100
    return (100 - scaled if lower_is_better else scaled), False


def score_communes(inputs: list[CommuneInput], weights: dict[str, float]) -> list[CommuneScore]:
    normalised = normalise_weights(weights)
    prepared = [
        CommuneInput(item.commune_code, {**item.raw, "confidence": confidence_value(item.levels)}, item.levels)
        for item in inputs
    ]
    bounds = {}
    for criterion in CRITERIA:
        values = [item.raw[criterion] for item in prepared if item.raw.get(criterion) is not None]
        bounds[criterion] = scaling_bounds(values) if values else None
    scores = []
    for item in prepared:
        available = [name for name in CRITERIA if item.raw.get(name) is not None and bounds[name] is not None]
        weight_total = sum(normalised[name] for name in available)
        results = []
        total = 0.0
        for criterion in CRITERIA:
            raw = item.raw.get(criterion)
            if criterion not in available or weight_total <= 0:
                results.append(CriterionResult(criterion, raw, None, 0.0, 0.0, False, True))
                continue
            low, high = bounds[criterion]
            scaled, no_spread = scale(raw, low, high, criterion in LOWER_IS_BETTER)
            weight = normalised[criterion] / weight_total
            contribution = weight * scaled
            total += contribution
            results.append(CriterionResult(criterion, raw, scaled, weight, contribution, no_spread, False))
        scores.append(CommuneScore(item.commune_code, total if weight_total > 0 else 0.0, item.raw["confidence"], 0, results))
    ordered = sorted(scores, key=lambda entry: (-entry.score, entry.commune_code))
    for position, entry in enumerate(ordered, 1):
        entry.rank = position
    return ordered


def shifted_weights(weights: dict[str, float], criterion: str, delta: float) -> dict[str, float]:
    base = normalise_weights(weights)
    current = base[criterion]
    target = min(max(current + delta, 0.0), 1.0)
    others = 1.0 - current
    result = {}
    for name, value in base.items():
        if name == criterion:
            result[name] = target
        elif others > 0:
            result[name] = value * (1.0 - target) / others
        else:
            result[name] = (1.0 - target) / (len(CRITERIA) - 1)
    return result


@dataclass
class SensitivityPoint:
    direction: str
    weight: float
    score: float
    delta: float
    rank: int
    in_top: bool


@dataclass
class SensitivityRow:
    criterion: str
    points: list[SensitivityPoint]


def sensitivity(inputs: list[CommuneInput], weights: dict[str, float], commune_code: str, top_n: int = 10) -> list[SensitivityRow]:
    baseline = {entry.commune_code: entry for entry in score_communes(inputs, weights)}
    if commune_code not in baseline:
        raise KeyError(commune_code)
    rows = []
    for criterion in CRITERIA:
        points = []
        for direction, delta in (("minus", -SENSITIVITY_STEP), ("plus", SENSITIVITY_STEP)):
            changed = shifted_weights(weights, criterion, delta)
            entry = {item.commune_code: item for item in score_communes(inputs, changed)}[commune_code]
            points.append(
                SensitivityPoint(
                    direction=direction,
                    weight=changed[criterion],
                    score=entry.score,
                    delta=entry.score - baseline[commune_code].score,
                    rank=entry.rank,
                    in_top=entry.rank <= top_n,
                )
            )
        rows.append(SensitivityRow(criterion, points))
    return rows
