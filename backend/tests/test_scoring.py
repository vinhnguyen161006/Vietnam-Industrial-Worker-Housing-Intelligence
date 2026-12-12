import pytest
from pydantic import ValidationError

from app.schemas.decision_support import ScoreWeights
from app.services.scoring import competition_ranks, composite, min_max


def test_min_max_scales_to_zero_hundred():
    assert min_max([10, 20, 30]) == pytest.approx([0, 50, 100])


def test_min_max_equal_values_all_zero():
    assert min_max([5, 5, 5]) == [0, 0, 0]


def test_min_max_single_value_is_zero():
    assert min_max([7]) == [0]


def test_min_max_ignores_none_in_bounds_and_keeps_position():
    assert min_max([10, None, 30]) == pytest.approx([0, None, 100])


def test_min_max_empty_list():
    assert min_max([]) == []


def test_min_max_all_none():
    assert min_max([None, None]) == [None, None]


def test_composite_equal_weights():
    assert composite({"population": 50, "population_density": 100}, {"population": 0.5, "population_density": 0.5}) == pytest.approx(75)


def test_composite_custom_weights():
    assert composite({"population": 50, "population_density": 100}, {"population": 0.8, "population_density": 0.2}) == pytest.approx(60)


def test_composite_missing_indicator_returns_none():
    assert composite({"population": 50, "population_density": None}, {"population": 0.5, "population_density": 0.5}) is None


def test_competition_ranks_share_rank_and_skip_next():
    assert competition_ranks([90, 80, 80, 70, None]) == [1, 2, 2, 4, None]


def test_competition_ranks_all_equal_are_first():
    assert competition_ranks([0, 0, 0]) == [1, 1, 1]


def test_weights_default_to_half_and_half():
    weights = ScoreWeights()
    assert weights.as_mapping() == {"population": 0.5, "population_density": 0.5}


def test_weights_must_sum_to_one():
    with pytest.raises(ValidationError):
        ScoreWeights(population_weight=0.5, density_weight=0.4)


def test_weights_out_of_range_rejected():
    with pytest.raises(ValidationError):
        ScoreWeights(population_weight=1.5, density_weight=-0.5)


def test_weights_extremes_are_valid():
    assert ScoreWeights(population_weight=1, density_weight=0).as_mapping() == {"population": 1, "population_density": 0}
