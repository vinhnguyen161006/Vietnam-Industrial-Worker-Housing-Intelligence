from dataclasses import dataclass, field


@dataclass(frozen=True)
class ParkInput:
    park_code: str
    area_ha: float
    occupancy: float | None


@dataclass(frozen=True)
class Scenario:
    out_of_province_share: float
    rent_share: float
    threshold_m: float
    tortuosity: float
    persons_per_unit: float


@dataclass
class ParkResult:
    park_code: str
    workers: float
    demand: float
    supply: float
    gap: float
    allocated: float
    unallocated: bool
    occupancy_assumed: bool


@dataclass
class ScenarioResult:
    parks: list[ParkResult]
    commune_gap: dict[str, float]
    total_gap: float
    total_allocated: float
    unallocated_parks: list[str] = field(default_factory=list)


def park_workers(total_workers: float, parks: list[ParkInput]) -> dict[str, float]:
    weights = {park.park_code: park.area_ha * (park.occupancy if park.occupancy is not None else 1.0) for park in parks}
    total = sum(weights.values())
    if total <= 0:
        return {code: 0.0 for code in weights}
    return {code: total_workers * weight / total for code, weight in weights.items()}


def demand(workers: float, out_of_province_share: float, rent_share: float) -> float:
    return workers * out_of_province_share * rent_share


def gap(demand_value: float, supply: float) -> float:
    return max(0.0, demand_value - supply)


def distance_weight(distance_m: float, tortuosity: float, threshold_m: float) -> float:
    return max(0.0, 1.0 - distance_m * tortuosity / threshold_m)


def normalised_weights(distances_m: dict[str, float], tortuosity: float, threshold_m: float) -> dict[str, float]:
    raw = {key: distance_weight(value, tortuosity, threshold_m) for key, value in distances_m.items()}
    total = sum(raw.values())
    if total <= 0:
        return {key: 0.0 for key in raw}
    return {key: value / total for key, value in raw.items()}


def allocate(gap_value: float, distances_m: dict[str, float], tortuosity: float, threshold_m: float) -> dict[str, float]:
    weights = normalised_weights(distances_m, tortuosity, threshold_m)
    return {key: gap_value * weight for key, weight in weights.items()}


def park_supply(
    project_units: dict[str, int], project_distances_m: dict[str, dict[str, float]], scenario: Scenario, park_codes: list[str]
) -> dict[str, float]:
    supply = {code: 0.0 for code in park_codes}
    for project, units in project_units.items():
        shares = normalised_weights(project_distances_m.get(project, {}), scenario.tortuosity, scenario.threshold_m)
        for code, share in shares.items():
            if code in supply:
                supply[code] += units * scenario.persons_per_unit * share
    return supply


def run_scenario(
    total_workers: float,
    parks: list[ParkInput],
    commune_distances_m: dict[str, dict[str, float]],
    project_units: dict[str, int],
    project_distances_m: dict[str, dict[str, float]],
    scenario: Scenario,
) -> ScenarioResult:
    workers = park_workers(total_workers, parks)
    supply = park_supply(project_units, project_distances_m, scenario, [park.park_code for park in parks])
    results = []
    commune_gap: dict[str, float] = {}
    unallocated_parks = []
    for park in parks:
        code = park.park_code
        demand_value = demand(workers[code], scenario.out_of_province_share, scenario.rent_share)
        gap_value = gap(demand_value, supply[code])
        distances = {commune: by_park[code] for commune, by_park in commune_distances_m.items() if code in by_park}
        shares = allocate(gap_value, distances, scenario.tortuosity, scenario.threshold_m)
        allocated = sum(shares.values())
        is_unallocated = gap_value > 0 and allocated == 0
        if is_unallocated:
            unallocated_parks.append(code)
        for commune, value in shares.items():
            commune_gap[commune] = commune_gap.get(commune, 0.0) + value
        results.append(
            ParkResult(
                park_code=code,
                workers=workers[code],
                demand=demand_value,
                supply=supply[code],
                gap=gap_value,
                allocated=allocated,
                unallocated=is_unallocated,
                occupancy_assumed=park.occupancy is None,
            )
        )
    return ScenarioResult(
        parks=results,
        commune_gap=commune_gap,
        total_gap=sum(result.gap for result in results),
        total_allocated=sum(commune_gap.values()),
        unallocated_parks=unallocated_parks,
    )
