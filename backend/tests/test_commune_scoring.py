import pytest

from app.services.commune_scoring import (
    CRITERIA,
    DEFAULT_WEIGHTS,
    CommuneInput,
    confidence_value,
    normalise_weights,
    scale,
    score_communes,
    sensitivity,
    shifted_weights,
)


def make_inputs(count=20):
    inputs = []
    for index in range(count):
        inputs.append(
            CommuneInput(
                f"{index:05d}",
                {
                    "allocated_gap": float(index * 100),
                    "access": float(index),
                    "labour_pool": float(1000 + index * 10),
                    "rent": 1_000_000.0 + index * 10_000,
                    "competition": float(index * 50),
                },
                ["C", "B"],
            )
        )
    return inputs


def test_default_weights_sum_to_one_and_match_the_plan():
    assert sum(DEFAULT_WEIGHTS.values()) == pytest.approx(1.0)
    assert DEFAULT_WEIGHTS == {"allocated_gap": 0.30, "access": 0.15, "labour_pool": 0.20, "rent": 0.10, "competition": 0.15, "confidence": 0.10}


def test_normalise_weights_rescales_to_one():
    result = normalise_weights({name: 10 for name in CRITERIA})
    assert sum(result.values()) == pytest.approx(1.0)
    assert all(value == pytest.approx(1 / 6) for value in result.values())


@pytest.mark.parametrize("weights", [{"allocated_gap": -1}, {name: 0 for name in CRITERIA}, {"unknown": 1}])
def test_invalid_weights_are_rejected(weights):
    with pytest.raises(ValueError):
        normalise_weights(weights)


def test_scale_clips_to_percentile_bounds():
    assert scale(5, 10, 20, False) == (0.0, False)
    assert scale(25, 10, 20, False) == (100.0, False)
    assert scale(15, 10, 20, False) == (50.0, False)


def test_scale_inverts_lower_is_better():
    assert scale(10, 10, 20, True) == (100.0, False)
    assert scale(20, 10, 20, True) == (0.0, False)


def test_no_spread_scores_neutral_and_is_marked():
    assert scale(7, 3, 3, False) == (50.0, True)


def test_confidence_value_averages_level_weights():
    assert confidence_value(["A", "D"]) == pytest.approx(0.625)
    assert confidence_value([]) == 0.25


def test_higher_inputs_rank_higher_and_competition_is_inverted():
    scores = {entry.commune_code: entry for entry in score_communes(make_inputs(), DEFAULT_WEIGHTS)}
    gap_only = score_communes(make_inputs(), {"allocated_gap": 1})
    assert gap_only[0].commune_code == "00019"
    competition_only = score_communes(make_inputs(), {"competition": 1})
    assert competition_only[0].commune_code == "00000"
    assert scores["00019"].score <= 100 and scores["00000"].score >= 0


def test_score_equals_weighted_sum_of_contributions():
    for entry in score_communes(make_inputs(), DEFAULT_WEIGHTS):
        assert entry.score == pytest.approx(sum(item.contribution for item in entry.criteria))
        assert sum(item.weight for item in entry.criteria) == pytest.approx(1.0)


def test_changing_a_weight_changes_the_ranking():
    default_top = score_communes(make_inputs(), DEFAULT_WEIGHTS)[0].commune_code
    competition_top = score_communes(make_inputs(), {"competition": 1})[0].commune_code
    assert default_top != competition_top


def test_missing_criterion_renormalises_weights_over_available_ones():
    inputs = make_inputs()
    inputs[0].raw["rent"] = None
    entry = next(item for item in score_communes(inputs, DEFAULT_WEIGHTS) if item.commune_code == "00000")
    rent = next(item for item in entry.criteria if item.criterion == "rent")
    assert rent.missing and rent.weight == 0
    assert sum(item.weight for item in entry.criteria) == pytest.approx(1.0)


def test_shifted_weights_rescale_others_and_keep_sum():
    shifted = shifted_weights(DEFAULT_WEIGHTS, "allocated_gap", 0.10)
    assert shifted["allocated_gap"] == pytest.approx(0.40)
    assert sum(shifted.values()) == pytest.approx(1.0)
    assert shifted["access"] == pytest.approx(0.15 * 0.60 / 0.70)
    lowered = shifted_weights(DEFAULT_WEIGHTS, "access", -0.20)
    assert lowered["access"] == 0.0
    assert sum(lowered.values()) == pytest.approx(1.0)


def test_sensitivity_reports_score_change_and_top_membership():
    rows = sensitivity(make_inputs(), DEFAULT_WEIGHTS, "00019", top_n=3)
    assert [row.criterion for row in rows] == CRITERIA
    for row in rows:
        assert [point.direction for point in row.points] == ["minus", "plus"]
        for point in row.points:
            assert point.in_top == (point.rank <= 3)
    gap_row = rows[0]
    assert gap_row.points[1].delta > gap_row.points[0].delta


def test_sensitivity_unknown_commune_raises():
    with pytest.raises(KeyError):
        sensitivity(make_inputs(), DEFAULT_WEIGHTS, "99999")
