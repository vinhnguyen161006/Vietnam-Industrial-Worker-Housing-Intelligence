import pytest

from app.services.directions import PathStep, merge_steps, shortest_path
from app.services.isochrone import Edge

LOCAL_M_PER_MINUTE = 20 * 1000 / 60


def edge(source, target, length=LOCAL_M_PER_MINUTE, oneway=False, motorbike=True, walk=True):
    return Edge(source, target, length, "local", oneway, motorbike, walk, (float(source), 0.0), (float(target), 0.0))


def test_the_path_takes_the_fastest_roads_and_keeps_their_direction():
    edges = [edge(1, 4, length=LOCAL_M_PER_MINUTE * 9), edge(1, 2), edge(3, 2), edge(3, 4)]
    minutes, steps = shortest_path(edges, 1, 4, "motorbike")
    assert minutes == pytest.approx(3)
    assert steps == [(1, True), (2, False), (3, True)]


def test_a_oneway_road_turns_a_motorbike_away_but_not_a_walker():
    edges = [edge(2, 1, oneway=True)]
    assert shortest_path(edges, 1, 2, "motorbike") is None
    assert shortest_path(edges, 1, 2, "walk")[1] == [(0, False)]


def test_no_path_between_separate_networks():
    assert shortest_path([edge(1, 2), edge(3, 4)], 1, 4, "walk") is None


def test_the_same_place_needs_no_road():
    assert shortest_path([edge(1, 2)], 1, 1, "walk") == (0.0, [])


def test_consecutive_pieces_of_one_road_become_one_step():
    steps = merge_steps([("A", "local", 100.0), ("A", "national", 50.0), (None, "alley", 200.0), ("A", "local", 300.0)])
    assert steps == [PathStep("A", "local", 150.0), PathStep(None, "alley", 200.0), PathStep("A", "local", 300.0)]


def test_a_tiny_link_does_not_split_a_road():
    steps = merge_steps([("A", "local", 100.0), (None, "alley", 20.0), ("A", "local", 30.0), ("B", "local", 200.0)])
    assert steps == [PathStep("A", "local", 150.0), PathStep("B", "local", 200.0)]
