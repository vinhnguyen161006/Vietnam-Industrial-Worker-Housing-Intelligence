import pytest

from app.schemas.platform import GapWeights
from app.services.market_gap import gap_scores, min_max


def test_min_max_scales_to_zero_hundred():
    assert min_max([10, 20, 30]) == [0.0, 50.0, 100.0]


def test_min_max_equal_values_are_zero():
    assert min_max([5, 5, 5]) == [0.0, 0.0, 0.0]


def test_min_max_keeps_missing_values_missing():
    assert min_max([None, 1, 3]) == [None, 0.0, 100.0]


def test_gap_scores_invert_competition():
    scores = gap_scores([1, 1], [1, 1], [0.0, 10.0], (0.0, 0.0, 1.0))
    assert [row[0] for row in scores] == [100.0, 0.0]


def test_gap_scores_weighted_sum():
    scores = gap_scores([0, 10], [0, 10], [0.0, 0.0], (0.5, 0.5, 0.0))
    assert [row[0] for row in scores] == [0.0, 100.0]


def test_weights_must_sum_to_one():
    with pytest.raises(ValueError):
        GapWeights(population=0.5, accessibility=0.5, competition=0.5)
    assert GapWeights().population == 0.4
