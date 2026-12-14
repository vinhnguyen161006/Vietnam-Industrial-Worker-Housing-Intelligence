from dataclasses import dataclass, replace

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.models import Commune, DataSource, HousingProject, IndustrialPark, Province, ProvinceWorker, RoadCalibration
from app.schemas.data_source import SourceRef
from app.schemas.demand import Assumption, CommuneDemand, DemandResponse, ParkDemand, ProvinceDemandList, ProvinceDemandSummary
from app.services.commune_service import ensure_province
from app.services.demand_model import ParkInput, Scenario, run_scenario

BORROWED_PROVINCE = "24"
DEFAULT_TORTUOSITY = 1.3
USER_ORIGIN = "user input"
MEASURED_ORIGIN = "measured from WeMap road routes, province median"
NATIONAL_ORIGIN = "measured from WeMap road routes, median of provinces"
DEFAULT_ORIGIN = "default assumption"
MEASURED_ORIGINS = {MEASURED_ORIGIN, NATIONAL_ORIGIN}
NO_PARKS = "no industrial parks with a location are loaded for this province"
COMMUNE_PARK_DISTANCE_SQL = text(
    "SELECT a.commune_code, a.park_code, a.metres FROM commune_access a "
    "JOIN industrial_parks p ON p.park_code = a.park_code WHERE p.province_code = :province"
)
PROJECT_PARK_DISTANCE_SQL = text(
    "SELECT h.project_code, p.park_code, ST_Distance(h.location::geography, p.location::geography) AS metres "
    "FROM housing_projects h JOIN industrial_parks p ON p.province_code = h.province_code WHERE h.province_code = :province AND h.status != 'planned'"
)


@dataclass(frozen=True)
class DemandParameters:
    rent_share: float = 0.6
    threshold_km: float = 30.0
    tortuosity: float | None = None
    persons_per_unit: float = 2.5
    out_of_province_share: float | None = None
    workers: float | None = None
    tortuosity_origin: str | None = None


def resolve_tortuosity(db: Session, parameters: DemandParameters, province: str) -> DemandParameters:
    if parameters.tortuosity_origin is not None:
        return parameters
    if parameters.tortuosity is not None:
        return replace(parameters, tortuosity_origin=USER_ORIGIN)
    own = db.get(RoadCalibration, province)
    if own is not None:
        return replace(parameters, tortuosity=float(own.k_median), tortuosity_origin=MEASURED_ORIGIN)
    national = db.scalar(select(func.percentile_cont(0.5).within_group(RoadCalibration.k_median)))
    if national is not None:
        return replace(parameters, tortuosity=float(national), tortuosity_origin=NATIONAL_ORIGIN)
    return replace(parameters, tortuosity=DEFAULT_TORTUOSITY, tortuosity_origin=DEFAULT_ORIGIN)


def latest_workers(db: Session, province: str) -> ProvinceWorker | None:
    return db.scalars(
        select(ProvinceWorker).where(ProvinceWorker.province_code == province).order_by(ProvinceWorker.year.desc()).limit(1)
    ).first()


def nested(rows, key_column: str) -> dict[str, dict[str, float]]:
    result: dict[str, dict[str, float]] = {}
    for row in rows:
        result.setdefault(getattr(row, key_column), {})[row.park_code] = float(row.metres)
    return result


def resolve_share(db: Session, province: str, own: ProvinceWorker | None, override: float | None) -> tuple[float | None, str | None]:
    if override is not None:
        return override, "user input"
    if own is not None and own.out_of_province_share is not None:
        return float(own.out_of_province_share), "province source"
    borrowed = latest_workers(db, BORROWED_PROVINCE)
    if borrowed is not None and borrowed.out_of_province_share is not None:
        return float(borrowed.out_of_province_share), "borrowed from Bắc Ninh"
    return None, None


def assumptions_for(parameters: DemandParameters, share: float | None, share_origin: str | None) -> list[Assumption]:
    items = [
        Assumption(name="rent_share", label="Share of out-of-province workers who rent (r)", value=parameters.rent_share, unit="share", level="D", origin="user assumption"),
        Assumption(name="threshold_km", label="Distance threshold (T)", value=parameters.threshold_km, unit="km", level="D", origin="user assumption"),
        Assumption(
            name="tortuosity",
            label="Road tortuosity factor (k)",
            value=float(parameters.tortuosity or DEFAULT_TORTUOSITY),
            unit="factor",
            level="C" if parameters.tortuosity_origin in MEASURED_ORIGINS else "D",
            origin=parameters.tortuosity_origin or DEFAULT_ORIGIN,
        ),
        Assumption(name="persons_per_unit", label="Persons per housing unit", value=parameters.persons_per_unit, unit="persons", level="D", origin="user assumption"),
    ]
    if share is not None:
        items.append(
            Assumption(
                name="out_of_province_share",
                label="Share of workers from outside the province (m)",
                value=share,
                unit="share",
                level="B" if share_origin == "province source" else "D",
                origin=share_origin or "",
            )
        )
    return items


def empty_response(province: str, message: str, parameters: DemandParameters) -> DemandResponse:
    return DemandResponse(
        province_code=province,
        status="no parks" if message == NO_PARKS else "no verified data",
        message=message,
        workers_total=None,
        workers_year=None,
        workers_level=None,
        workers_source=None,
        share_origin=None,
        assumptions=assumptions_for(parameters, None, None),
        parks=[],
        communes=[],
        total_demand=0,
        total_supply=0,
        total_gap=0,
        total_allocated=0,
        unallocated_parks=[],
    )


@dataclass
class ScenarioInputs:
    parks: list[IndustrialPark]
    workers_total: float
    workers_level: str
    workers_year: int | None
    workers_source_id: int | None
    share: float
    share_origin: str | None
    scenario: Scenario
    commune_distances: dict[str, dict[str, float]]
    project_units: dict[str, int]
    project_distances: dict[str, dict[str, float]]


def load_scenario_inputs(db: Session, province: str, parameters: DemandParameters) -> ScenarioInputs | str:
    ensure_province(db, province)
    parks = db.scalars(select(IndustrialPark).where(IndustrialPark.province_code == province).order_by(IndustrialPark.park_code)).all()
    if not parks:
        return NO_PARKS
    own = latest_workers(db, province)
    workers_total = parameters.workers if parameters.workers is not None else (float(own.workers) if own else None)
    share, share_origin = resolve_share(db, province, own, parameters.out_of_province_share)
    if workers_total is None:
        return "no verified worker total for this province; enter a value to run a scenario"
    if share is None:
        return "no out-of-province share available; enter a value to run a scenario"
    scenario = Scenario(
        out_of_province_share=share,
        rent_share=parameters.rent_share,
        threshold_m=parameters.threshold_km * 1000,
        tortuosity=parameters.tortuosity,
        persons_per_unit=parameters.persons_per_unit,
    )
    project_units = {
        row.project_code: row.units
        for row in db.execute(
            select(HousingProject.project_code, HousingProject.units).where(
                HousingProject.province_code == province, HousingProject.status != "planned"
            )
        )
    }
    from_own = own is not None and parameters.workers is None
    return ScenarioInputs(
        parks=list(parks),
        workers_total=workers_total,
        workers_level=own.confidence_level if from_own else "D",
        workers_year=own.year if from_own else None,
        workers_source_id=own.source_id if from_own else None,
        share=share,
        share_origin=share_origin,
        scenario=scenario,
        commune_distances=nested(db.execute(COMMUNE_PARK_DISTANCE_SQL, {"province": province}), "commune_code"),
        project_units=project_units,
        project_distances=nested(db.execute(PROJECT_PARK_DISTANCE_SQL, {"province": province}), "project_code"),
    )


def compute_demand(db: Session, province: str, parameters: DemandParameters) -> DemandResponse:
    parameters = resolve_tortuosity(db, parameters, province)
    loaded = load_scenario_inputs(db, province, parameters)
    if isinstance(loaded, str):
        return empty_response(province, loaded, parameters)
    parks = loaded.parks
    workers_total = loaded.workers_total
    share = loaded.share
    share_origin = loaded.share_origin
    scenario = loaded.scenario
    commune_distances = loaded.commune_distances
    project_units = loaded.project_units
    project_distances = loaded.project_distances
    result = run_scenario(
        workers_total,
        [ParkInput(park.park_code, float(park.area_ha), float(park.occupancy) if park.occupancy is not None else None) for park in parks],
        commune_distances,
        project_units,
        project_distances,
        scenario,
    )
    by_code = {park.park_code: park for park in parks}
    names = dict(db.execute(select(Commune.commune_code, Commune.commune_name).where(Commune.province_code == province)).all())
    source = db.get(DataSource, loaded.workers_source_id) if loaded.workers_source_id else None
    return DemandResponse(
        province_code=province,
        status="ok",
        message=None,
        workers_total=workers_total,
        workers_year=loaded.workers_year,
        workers_level=loaded.workers_level,
        workers_source=SourceRef.model_validate(source) if source else None,
        share_origin=share_origin,
        assumptions=assumptions_for(parameters, share, share_origin),
        parks=[
            ParkDemand(
                park_code=item.park_code,
                name=by_code[item.park_code].name,
                area_ha=float(by_code[item.park_code].area_ha),
                occupancy=float(by_code[item.park_code].occupancy) if by_code[item.park_code].occupancy is not None else None,
                occupancy_assumed=item.occupancy_assumed,
                workers=item.workers,
                demand=item.demand,
                supply=item.supply,
                gap=item.gap,
                allocated=item.allocated,
                unallocated=item.unallocated,
                workers_level="C",
            )
            for item in result.parks
        ],
        communes=[
            CommuneDemand(commune_code=code, commune_name=names.get(code, code), allocated_gap=value)
            for code, value in sorted(result.commune_gap.items(), key=lambda pair: -pair[1])
        ],
        total_demand=sum(item.demand for item in result.parks),
        total_supply=sum(item.supply for item in result.parks),
        total_gap=result.total_gap,
        total_allocated=result.total_allocated,
        unallocated_parks=result.unallocated_parks,
    )


def province_summaries(db: Session, parameters: DemandParameters) -> ProvinceDemandList:
    items = []
    for province in db.scalars(select(Province).order_by(Province.province_code)).all():
        result = compute_demand(db, province.province_code, parameters)
        items.append(
            ProvinceDemandSummary(
                province_code=province.province_code,
                province_name=province.province_name,
                status=result.status,
                parks=len(result.parks),
                workers_total=result.workers_total,
                workers_level=result.workers_level,
                total_demand=result.total_demand,
                total_supply=result.total_supply,
                total_gap=result.total_gap,
            )
        )
    return ProvinceDemandList(items=items)
