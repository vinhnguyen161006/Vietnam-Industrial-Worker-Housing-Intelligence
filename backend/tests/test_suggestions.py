import numpy as np

from app.services.suggestion_service import count_nearby, spread_out


def test_suggestions_keep_their_distance():
    metre = 1 / 111320
    points = [(11.0, 107.0), (11.0 + 100 * metre, 107.0), (11.0 + 450 * metre, 107.0), (11.0 + 1000 * metre, 107.0)]
    assert spread_out(points, 400, 5) == [0, 2, 3]
    assert spread_out(points, 400, 2) == [0, 2]
    assert spread_out([], 400, 5) == []


def test_nearby_places_are_counted_per_kind():
    metre = 1 / 111320
    places = np.array([(11.0, 107.0), (11.0 + 399 * metre, 107.0), (11.0 + 401 * metre, 107.0)])
    flags = np.array([(1, 1), (1, 0), (1, 1)])
    assert count_nearby(np.array([(11.0, 107.0)]), places, flags, 400).tolist() == [[2, 1]]
    assert count_nearby(np.array([(11.0, 107.0)]), np.zeros((0, 2)), np.zeros((0, 2), dtype=int), 400).tolist() == [[0, 0]]
