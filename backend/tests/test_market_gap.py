import pytest

from app.schemas.platform import GapWeights
from app.services.market_gap import MIN_POIS, gap_scores, is_insufficient, min_max, rank_stability
from app.taxonomy import CHAINS, TARGET_GROUPS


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


def test_communes_without_population_or_with_few_pois_are_insufficient():
    assert is_insufficient(None, 500)
    assert is_insufficient(1000, MIN_POIS - 1)
    assert not is_insufficient(1000, MIN_POIS)
    assert MIN_POIS == 100


def test_target_groups_merge_spellings_and_never_overlap():
    groups = {code: subtypes for code, _, subtypes in TARGET_GROUPS}
    assert {"tạp hóa", "tạp hoá", "convenience", "supermarket"} <= set(groups["grocery"])
    every = [subtype for subtypes in groups.values() for subtype in subtypes]
    assert len(every) == len(set(every))
    assert not {"cửa hàng", "tiệm", "shop"} & set(every)
    assert {group for _, _, _, group in CHAINS} <= set(groups)


def test_stability_of_a_dominant_commune():
    result = rank_stability([(100, 100, 100), (50, 40, 30), (0, 10, 20)], (0.4, 0.3, 0.3), ["a", "b", "c"], top_n=1)
    assert (result[0].top_count, result[0].scenarios, result[0].best_rank, result[0].worst_rank) == (7, 7, 1, 1)
    assert result[2].top_count == 0


def test_stability_sees_a_rank_that_depends_on_the_weights():
    result = rank_stability([(100, 0, 0), (0, 72, 72)], (0.4, 0.3, 0.3), ["a", "b"], top_n=1)
    assert 0 < result[0].top_count < 7
    assert (result[0].best_rank, result[0].worst_rank) == (1, 2)


def test_stability_with_one_weight_and_ties():
    result = rank_stability([(10, 0, 0), (10, 90, 90)], (1.0, 0.0, 0.0), ["b", "a"], top_n=1)
    assert [entry.best_rank for entry in result] == [2, 1]
    assert [entry.worst_rank for entry in result] == [2, 1]
