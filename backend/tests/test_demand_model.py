import pytest

from app.services.demand_model import (
    ParkInput,
    Scenario,
    allocate,
    demand,
    distance_weight,
    gap,
    normalised_weights,
    park_supply,
    park_workers,
    run_scenario,
)

SCENARIO = Scenario(out_of_province_share=0.64, rent_share=0.6, threshold_m=30_000, tortuosity=1.0, persons_per_unit=2.0)


def test_reference_demand_and_gap():
    assert demand(40_000, 0.64, 0.6) == pytest.approx(15_360)
    assert gap(15_360, 5_000) == pytest.approx(10_360)


def test_gap_never_negative():
    assert gap(1_000, 5_000) == 0


def test_reference_allocation_between_two_communes():
    weights = normalised_weights({"a": 10_000, "b": 20_000}, 1.0, 30_000)
    assert weights["a"] == pytest.approx(2 / 3)
    assert weights["b"] == pytest.approx(1 / 3)
    shares = allocate(10_360, {"a": 10_000, "b": 20_000}, 1.0, 30_000)
    assert shares["a"] == pytest.approx(6_906.67, abs=0.01)
    assert shares["b"] == pytest.approx(3_453.33, abs=0.01)
    assert sum(shares.values()) == pytest.approx(10_360)


def test_distance_weight_is_zero_beyond_threshold_and_scaled_by_tortuosity():
    assert distance_weight(30_000, 1.0, 30_000) == 0
    assert distance_weight(40_000, 1.0, 30_000) == 0
    assert distance_weight(10_000, 1.5, 30_000) == pytest.approx(0.5)


def test_park_workers_split_by_area_times_occupancy():
    parks = [ParkInput("p1", 100, 0.5), ParkInput("p2", 100, 1.0), ParkInput("p3", 100, None)]
    workers = park_workers(1_000, parks)
    assert workers["p1"] == pytest.approx(200)
    assert workers["p2"] == pytest.approx(400)
    assert workers["p3"] == pytest.approx(400)
    assert sum(workers.values()) == pytest.approx(1_000)


def test_park_supply_splits_project_across_parks_in_range():
    supply = park_supply({"h": 100}, {"h": {"p1": 10_000, "p2": 20_000, "p3": 40_000}}, SCENARIO, ["p1", "p2", "p3"])
    assert supply["p1"] == pytest.approx(200 * 2 / 3)
    assert supply["p2"] == pytest.approx(200 * 1 / 3)
    assert supply["p3"] == 0


def test_run_scenario_reference_case():
    parks = [ParkInput("p1", 100, 1.0)]
    communes = {"a": {"p1": 10_000}, "b": {"p1": 20_000}}
    projects = {"h": 2_500}
    result = run_scenario(40_000, parks, communes, projects, {"h": {"p1": 0}}, SCENARIO)
    park = result.parks[0]
    assert park.demand == pytest.approx(15_360)
    assert park.supply == pytest.approx(5_000)
    assert park.gap == pytest.approx(10_360)
    assert result.commune_gap["a"] == pytest.approx(6_906.67, abs=0.01)
    assert result.commune_gap["b"] == pytest.approx(3_453.33, abs=0.01)


def test_allocated_gap_never_exceeds_total_gap():
    parks = [ParkInput("p1", 120, 0.7), ParkInput("p2", 300, None), ParkInput("p3", 80, 0.9)]
    communes = {
        "a": {"p1": 5_000, "p2": 12_000, "p3": 45_000},
        "b": {"p1": 25_000, "p2": 8_000, "p3": 9_000},
        "c": {"p1": 50_000, "p2": 50_000, "p3": 50_000},
    }
    result = run_scenario(60_000, parks, communes, {}, {}, SCENARIO)
    assert result.total_allocated <= result.total_gap + 1e-9


def test_park_without_commune_in_range_is_reported_unallocated():
    parks = [ParkInput("p1", 100, 1.0), ParkInput("p2", 100, 1.0)]
    communes = {"a": {"p1": 5_000, "p2": 90_000}}
    result = run_scenario(10_000, parks, communes, {}, {}, SCENARIO)
    assert result.unallocated_parks == ["p2"]
    assert result.total_allocated < result.total_gap


def test_more_supply_than_demand_gives_zero_gap_and_no_allocation():
    parks = [ParkInput("p1", 100, 1.0)]
    result = run_scenario(1_000, parks, {"a": {"p1": 1_000}}, {"h": 10_000}, {"h": {"p1": 0}}, SCENARIO)
    assert result.parks[0].gap == 0
    assert result.commune_gap.get("a", 0) == 0
    assert result.unallocated_parks == []


def test_scenario_changes_move_demand_as_formula_says():
    parks = [ParkInput("p1", 100, 1.0)]
    low = run_scenario(10_000, parks, {"a": {"p1": 1_000}}, {}, {}, Scenario(0.5, 0.2, 30_000, 1.0, 2.0))
    high = run_scenario(10_000, parks, {"a": {"p1": 1_000}}, {}, {}, Scenario(0.5, 0.4, 30_000, 1.0, 2.0))
    assert high.parks[0].demand == pytest.approx(2 * low.parks[0].demand)
