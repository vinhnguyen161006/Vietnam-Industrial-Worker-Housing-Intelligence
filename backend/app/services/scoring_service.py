from dataclasses import dataclass

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import Commune, RentalPrice
from app.schemas.scoring import (
    CriterionOut,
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
from app.services.demand_service import DemandParameters, assumptions_for, load_scenario_inputs, nested

LOCALITY_CODES = ["24", "31", "75"]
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


def parameters_for(scenario: ScenarioParams, province: str) -> DemandParameters:
    workers = (scenario.workers or {}).get(province)
    return DemandParameters(
        rent_share=scenario.r,
        threshold_km=scenario.T,
        tortuosity=scenario.k,
        persons_per_unit=scenario.persons_per_unit,
        out_of_province_share=scenario.m,
        workers=workers,
    )


def reference_rent_band(db: Session, province: str) -> tuple[float, str] | None:
    row = db.scalars(
        select(RentalPrice).where(RentalPrice.province_code == province).order_by(RentalPrice.effective_date.desc()).limit(1)
    ).first()
    if row is None:
        return None
    return (row.min_vnd + row.max_vnd) / 2, row.confidence_level


def gather(db: Session, scenario: ScenarioParams) -> tuple[list[CommuneInput], dict[str, CommuneMeta], list[str]]:
    inputs: list[CommuneInput] = []
    meta: dict[str, CommuneMeta] = {}
    notes: list[str] = []
    for province in LOCALITY_CODES:
        parameters = parameters_for(scenario, province)
        loaded = load_scenario_inputs(db, province, parameters)
        communes = db.scalars(select(Commune).where(Commune.province_code == province).order_by(Commune.commune_code)).all()
        threshold_m = parameters.threshold_km * 1000
        commune_gap: dict[str, float] = {}
        park_levels: dict[str, str] = {}
        commune_park: dict[str, dict[str, float]] = {}
        project_info: dict[str, tuple[int, float | None, str]] = {}
        commune_project: dict[str, dict[str, float]] = {}
        if isinstance(loaded, str):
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
            if loaded.share_origin and loaded.share_origin != "province source":
                notes.append(f"Province {province}: out-of-province share is {loaded.share_origin} (level D).")
            if loaded.workers_level == "D":
                notes.append(f"Province {province}: worker total is a user input (level D).")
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
            if not isinstance(loaded, str):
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
            if project_info:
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
    return inputs, meta, notes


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


def score(db: Session, request: ScoreRequest) -> ScoreResponse:
    inputs, meta, notes = gather(db, request.scenario)
    weights = normalise_weights(request.weights or DEFAULT_WEIGHTS)
    ranked = score_communes(inputs, weights)
    if request.province:
        scoped = [entry for entry in ranked if meta[entry.commune_code].province_code == request.province]
    else:
        scoped = ranked
    selected = next((entry for entry in ranked if entry.commune_code == request.commune), None)
    parameters = parameters_for(request.scenario, "24")
    return ScoreResponse(
        weights={key: round(value, 6) for key, value in weights.items()},
        assumptions=assumptions_for(parameters, request.scenario.m, "user input" if request.scenario.m is not None else None),
        total=len(ranked),
        items=[to_scored(entry, meta) for entry in scoped[: request.top_n]],
        selected=to_scored(selected, meta) if selected else None,
        notes=notes,
        disclaimer=DISCLAIMER,
    )


def commune_sensitivity(db: Session, request: SensitivityRequest) -> SensitivityResponse:
    inputs, meta, _ = gather(db, request.scenario)
    weights = normalise_weights(request.weights or DEFAULT_WEIGHTS)
    if request.commune not in meta:
        raise LookupError(f"Commune {request.commune} is not one of the 308 scored communes")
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
