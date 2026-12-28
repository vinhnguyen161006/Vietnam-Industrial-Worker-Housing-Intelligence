from app.services.gap_validation import dedupe_points, top_share

METRE = 1 / 111320


def test_points_closer_than_the_limit_are_one_store():
    assert len(dedupe_points([(11.0, 107.0, "a"), (11.0 + 50 * METRE, 107.0, "a")])) == 1
    assert len(dedupe_points([(11.0, 107.0, "a"), (11.0 + 150 * METRE, 107.0, "a")])) == 2


def test_top_share_counts_stores_in_the_best_communes():
    scores = {"a": 3.0, "b": 2.0, "c": 1.0}
    assert top_share(scores, {"a": 1, "c": 3}, 1) == 0.25
    assert top_share(scores, {"a": 1, "c": 3}, 3) == 1.0


def test_top_share_without_stores_is_none():
    assert top_share({"a": 1.0}, {}, 1) is None


def test_stores_outside_the_ranking_stay_in_the_total():
    assert top_share({"a": 1.0}, {"a": 1, "unranked": 1}, 5) == 0.5
