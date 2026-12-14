from collections import OrderedDict
from dataclasses import dataclass
from statistics import median

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import Commune, Province, RentalPrice
from app.schemas.scoring import (
    CriterionOut,
    ProvinceScoreList,
    ProvinceScoreSummary,
    ScenarioParams,
    ScoredCommune,
    ScoreRequest,
    ScoreResponse,
    SensitivityPointOut,
    SensitivityRequest,
    SensitivityResponse,
    SensitivityRowOut,
)
from app.services.commune_scoring import (
    CRITERIA,
    DEFAULT_WEIGHTS,
    LOWER_IS_BETTER,
    CommuneInput,
    CommuneScore,
    normalise_weights,
    score_communes,
    sensitivity,
)
from app.services.demand_model import ParkInput, distance_weight, run_scenario
from app.services.demand_service import NO_PARKS, DemandParameters, assumptions_for, load_scenario_inputs, nested, resolve_tortuosity

CACHE_SIZE = 32
HISTOGRAM_BINS = 20
DATA_VERSION_SQL = text(
    "SELECT (SELECT max(id) FROM etl_runs), "
    + ", ".join(
        f"(SELECT count(*) FROM {table}), (SELECT max(id) FROM {table})"
        for table in ("industrial_parks", "housing_projects", "province_workers", "rental_prices", "communes")
    )
)
CRITERION_LABELS = {
    "allocated_gap": ("Allocated housing gap", "persons"),
    "access": ("Access to industrial parks", "index"),
    "labour_pool": ("Labour pool (commune population)", "persons"),
    "rent": ("Reference rent", "VND/month"),
    "competition": ("Competing housing supply", "persons"),
    "confidence": ("Data confidence", "0 to 1"),
}
DISCLAIMER = (
    "Preliminary screening score, not an investment feasibility assessment. Weights are the team's starting choice, "
    "not sourced. Scenario parameters are level D assumptions."
)
COMMUNE_PROJECT_DISTANCE_SQL = text(
    "SELECT c.commune_code, h.project_code AS park_code, "
    "ST_Distance(ST_PointOnSurface(c.geometry)::geography, h.location::geography) AS metres "
    "FROM communes c JOIN housing_projects h ON h.province_code = c.province_code WHERE c.province_code = :province"
)


@dataclass
class CommuneMeta:
    name: str
    province_code: str


def parameters_for(db: Session, scenario: ScenarioParams, province: str) -> DemandParameters:
    workers = (scenario.workers or {}).get(province)
    return resolve_tortuosity(
        db,
        DemandParameters(
            rent_share=scenario.r,
            threshold_km=scenario.T,
            tortuosity=scenario.k,
            persons_per_unit=scenario.persons_per_unit,
            out_of_province_share=scenario.m,
            workers=workers,
        ),
        province,
    )


def reference_rent_band(db: Session, province: str) -> tuple[float, str] | None:
    row = db.scalars(
        select(RentalPrice).where(RentalPrice.province_code == province).order_by(RentalPrice.effective_date.desc()).limit(1)
    ).first()
    if row is None:
        return None
    return (row.min_vnd + row.max_vnd) / 2, row.confidence_level


Gathered = tuple[list[CommuneInput], dict[str, CommuneMeta], list[str]]
_cache: "OrderedDict[tuple[str, tuple], Gathered]" = OrderedDict()


def grouped_notes(groups: dict[str, list[str]]) -> list[str]:
    return [f"Provinces {', '.join(sorted(codes))}: {message}." for message, codes in groups.items() if codes]


def gather(db: Session, scenario: ScenarioParams) -> Gathered:
    inputs: list[CommuneInput] = []
    meta: dict[str, CommuneMeta] = {}
    groups: dict[str, list[str]] = {
        "no industrial parks loaded, so allocated gap and access are 0": [],
        "out-of-province share borrowed from Bắc Ninh (level D)": [],
        "worker total estimated from Bắc Ninh workers per hectare (level D)": [],
        "worker total is a user input (level D)": [],
    }
    notes: list[str] = []
    all_communes = db.execute(
        select(Commune.commune_code, Commune.commune_name, Commune.province_code, Commune.population, Commune.confidence_level).order_by(
            Commune.commune_code
        )
    ).all()
    by_province: dict[str, list] = {}
    for row in all_communes:
        by_province.setdefault(row.province_code, []).append(row)
    for province in db.scalars(select(Province.province_code).order_by(Province.province_code)).all():
        communes = by_province.get(province, [])
        if not communes:
            continue
        parameters = parameters_for(db, scenario, province)
        loaded = load_scenario_inputs(db, province, parameters)
        threshold_m = parameters.threshold_km * 1000
        commune_gap: dict[str, float] = {}
        park_levels: dict[str, str] = {}
        commune_park: dict[str, dict[str, float]] = {}
        project_info: dict[str, tuple[int, float | None, str]] = {}
        commune_project: dict[str, dict[str, float]] = {}
        no_parks = loaded == NO_PARKS
        if no_parks:
            groups["no industrial parks loaded, so allocated gap and access are 0"].append(province)
        elif isinstance(loaded, str):
            notes.append(f"Province {province}: {loaded}. Allocated gap and access are missing for its communes.")
        else:
            result = run_scenario(
                loaded.workers_total,
                [ParkInput(p.park_code, float(p.area_ha), float(p.occupancy) if p.occupancy is not None else None) for p in loaded.parks],
                loaded.commune_distances,
                loaded.project_units,
                loaded.project_distances,
                loaded.scenario,
            )
            commune_gap = result.commune_gap
            park_levels = {park.park_code: park.confidence_level for park in loaded.parks}
            commune_park = loaded.commune_distances
            if loaded.share_origin == "borrowed from Bắc Ninh":
                groups["out-of-province share borrowed from Bắc Ninh (level D)"].append(province)
            if parameters.workers is not None:
                groups["worker total is a user input (level D)"].append(province)
            elif loaded.workers_level == "D":
                groups["worker total estimated from Bắc Ninh workers per hectare (level D)"].append(province)
        rows = db.execute(
            text("SELECT project_code, units, rent_vnd_month, confidence_level FROM housing_projects WHERE province_code = :p"),
            {"p": province},
        ).all()
        project_info = {row.project_code: (row.units, row.rent_vnd_month, row.confidence_level) for row in rows}
        commune_project = nested(db.execute(COMMUNE_PROJECT_DISTANCE_SQL, {"province": province}), "commune_code")
        band = reference_rent_band(db, province)
        for commune in communes:
            code = commune.commune_code
            meta[code] = CommuneMeta(commune.commune_name, province)
            levels: list[str] = []
            raw: dict[str, float | None] = {"allocated_gap": None, "access": None, "labour_pool": None, "rent": None, "competition": None}
            if commune.population is not None:
                raw["labour_pool"] = float(commune.population)
                levels.append(commune.confidence_level or "D")
            if no_parks:
                raw["allocated_gap"] = 0.0
                raw["access"] = 0.0
            elif not isinstance(loaded, str):
                raw["allocated_gap"] = commune_gap.get(code, 0.0)
                levels.append(loaded.workers_level)
                distances = commune_park.get(code, {})
                raw["access"] = sum(distance_weight(value, parameters.tortuosity, threshold_m) for value in distances.values())
                levels.extend(park_levels[park] for park, value in distances.items() if value * parameters.tortuosity <= threshold_m)
            near = {
                project: project_info[project]
                for project, value in commune_project.get(code, {}).items()
                if value * parameters.tortuosity <= threshold_m
            }
            raw["competition"] = float(sum(units for units, _, _ in near.values()) * parameters.persons_per_unit)
            levels.extend(level for _, _, level in near.values())
            rents = [rent for _, rent, _ in near.values() if rent is not None]
            if rents:
                raw["rent"] = float(sum(rents) / len(rents))
                levels.extend(level for _, rent, level in near.values() if rent is not None)
            elif band is not None:
                raw["rent"] = band[0]
                levels.append(band[1])
            inputs.append(CommuneInput(code, raw, levels))
    return inputs, meta, notes + grouped_notes(groups)


def gather_cached(db: Session, scenario: ScenarioParams) -> Gathered:
    key = (scenario.model_dump_json(), tuple(db.execute(DATA_VERSION_SQL).one()))
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    result = gather(db, scenario)
    _cache[key] = result
    if len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)
    return result


def to_scored(entry: CommuneScore, meta: dict[str, CommuneMeta]) -> ScoredCommune:
    return ScoredCommune(
        rank=entry.rank,
        commune_code=entry.commune_code,
        commune_name=meta[entry.commune_code].name,
        province_code=meta[entry.commune_code].province_code,
        score=entry.score,
        confidence=entry.confidence,
        missing=[item.criterion for item in entry.criteria if item.missing],
        criteria=[
            CriterionOut(
                criterion=item.criterion,
                label=CRITERION_LABELS[item.criterion][0],
                unit=CRITERION_LABELS[item.criterion][1],
                lower_is_better=item.criterion in LOWER_IS_BETTER,
                raw=item.raw,
                scaled=item.scaled,
                weight=item.weight,
                contribution=item.contribution,
                no_spread=item.no_spread,
                missing=item.missing,
            )
            for item in entry.criteria
        ],
    )


def score_histogram(scores: list[float], bins: int = HISTOGRAM_BINS) -> list[int]:
    counts = [0] * bins
    for value in scores:
        counts[min(bins - 1, max(0, int(value * bins / 100)))] += 1
    return counts


def score(db: Session, request: ScoreRequest) -> ScoreResponse:
    inputs, meta, notes = gather_cached(db, request.scenario)
    weights = normalise_weights(request.weights or DEFAULT_WEIGHTS)
    ranked = score_communes(inputs, weights)
    if request.province:
        scoped = [entry for entry in ranked if meta[entry.commune_code].province_code == request.province]
    else:
        scoped = ranked
    selected = next((entry for entry in ranked if entry.commune_code == request.commune), None)
    parameters = parameters_for(db, request.scenario, "24")
    return ScoreResponse(
        weights={key: round(value, 6) for key, value in weights.items()},
        assumptions=assumptions_for(parameters, request.scenario.m, "user input" if request.scenario.m is not None else None),
        total=len(ranked),
        histogram=score_histogram([entry.score for entry in ranked]),
        items=[to_scored(entry, meta) for entry in scoped[: request.top_n]],
        selected=to_scored(selected, meta) if selected else None,
        notes=notes,
        disclaimer=DISCLAIMER,
    )


def province_scores(db: Session, request: ScoreRequest) -> ProvinceScoreList:
    inputs, meta, _ = gather_cached(db, request.scenario)
    weights = normalise_weights(request.weights or DEFAULT_WEIGHTS)
    groups: dict[str, list[CommuneScore]] = {}
    for entry in score_communes(inputs, weights):
        groups.setdefault(meta[entry.commune_code].province_code, []).append(entry)
    items = []
    for code, entries in sorted(groups.items()):
        scores = sorted(entry.score for entry in entries)
        criteria: dict[str, float | None] = {}
        for key in CRITERIA:
            values = [
                item.scaled
                for entry in entries
                for item in entry.criteria
                if item.criterion == key and item.scaled is not None
            ]
            criteria[key] = round(sum(values) / len(values), 2) if values else None
        items.append(
            ProvinceScoreSummary(
                province_code=code,
                communes=len(entries),
                mean_score=round(sum(scores) / len(scores), 2),
                median_score=round(median(scores), 2),
                max_score=scores[-1],
                top_100=sum(1 for entry in entries if entry.rank <= 100),
                criteria=criteria,
                histogram=score_histogram(scores),
            )
        )
    return ProvinceScoreList(weights={key: round(value, 6) for key, value in weights.items()}, items=items)


def commune_sensitivity(db: Session, request: SensitivityRequest) -> SensitivityResponse:
    inputs, meta, _ = gather_cached(db, request.scenario)
    weights = normalise_weights(request.weights or DEFAULT_WEIGHTS)
    if request.commune not in meta:
        raise LookupError(f"Commune {request.commune} is not one of the scored communes")
    baseline = next(entry for entry in score_communes(inputs, weights) if entry.commune_code == request.commune)
    rows = sensitivity(inputs, weights, request.commune, request.top_n)
    return SensitivityResponse(
        commune_code=request.commune,
        commune_name=meta[request.commune].name,
        baseline_score=baseline.score,
        baseline_rank=baseline.rank,
        top_n=request.top_n,
        rows=[
            SensitivityRowOut(
                criterion=row.criterion,
                label=CRITERION_LABELS[row.criterion][0],
                weight=weights[row.criterion],
                points=[SensitivityPointOut(**point.__dict__) for point in row.points],
            )
            for row in rows
        ],
    )
