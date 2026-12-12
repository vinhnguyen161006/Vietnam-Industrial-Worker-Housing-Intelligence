from sqlalchemy.orm import Session

from app.core.errors import InvalidRequestError
from app.schemas.decision_support import (
    IndicatorInfo,
    IndicatorScore,
    ProvinceScore,
    ScoreResponse,
    ScoreWeights,
)
from app.services.population_service import dataset_meta
from app.services.province_service import population_subquery, summary_statement
from app.services.scoring import INDICATORS, competition_ranks, composite, min_max


def _value(row, key: str) -> float | None:
    value = getattr(row, key)
    return None if value is None else float(value)


def score_provinces(db: Session, year: int, weights: ScoreWeights) -> ScoreResponse:
    rows = db.execute(summary_statement(population_subquery(year))).all()
    weight_map = weights.as_mapping()
    values = {indicator.key: [_value(row, indicator.key) for row in rows] for indicator in INDICATORS}
    scores = {key: min_max(column) for key, column in values.items()}
    totals = [
        composite({key: scores[key][index] for key in scores}, weight_map) for index in range(len(rows))
    ]
    ranks = competition_ranks(totals)
    items = [
        ProvinceScore(
            rank=ranks[index],
            province_code=row.province_code,
            province_name=row.province_name,
            province_name_en=row.province_name_en,
            unit_type=row.unit_type,
            score=totals[index],
            indicators={
                key: IndicatorScore(
                    value=values[key][index],
                    score=scores[key][index],
                    contribution=None if scores[key][index] is None else weight_map[key] * scores[key][index],
                )
                for key in scores
            },
        )
        for index, row in enumerate(rows)
    ]
    items.sort(key=lambda item: (item.score is None, -(item.score or 0), item.province_code))
    indicators = []
    for indicator in INDICATORS:
        present = [value for value in values[indicator.key] if value is not None]
        indicators.append(
            IndicatorInfo(
                key=indicator.key,
                label=indicator.label,
                unit=indicator.unit,
                weight=weight_map[indicator.key],
                min=min(present) if present else None,
                max=max(present) if present else None,
            )
        )
    return ScoreResponse(
        weights=weights,
        indicators=indicators,
        items=items,
        province_count=len(items),
        meta=dataset_meta(db, year),
    )


def compare(db: Session, year: int, codes: list[str], weights: ScoreWeights) -> ScoreResponse:
    ranking = score_provinces(db, year, weights)
    by_code = {item.province_code: item for item in ranking.items}
    unknown = [code for code in codes if code not in by_code]
    if unknown:
        raise InvalidRequestError(
            f"Unknown province codes: {', '.join(unknown)}",
            [{"location": ["body", "province_codes"], "message": f"Unknown province code {code}", "type": "unknown_code"} for code in unknown],
        )
    return ranking.model_copy(update={"items": [by_code[code] for code in codes]})
