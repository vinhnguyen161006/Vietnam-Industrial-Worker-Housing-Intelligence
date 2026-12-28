import json

import pytest
import shapely

from app.services.isochrone import Edge, Start, reached_segments, to_geojson, travel_times

LOCAL_M_PER_MINUTE = 20 * 1000 / 60


def edge(source, target, length=LOCAL_M_PER_MINUTE, oneway=False, motorbike=True, walk=True, road_class="local"):
    return Edge(source, target, length, road_class, oneway, motorbike, walk, (float(source), 0.0), (float(target), 0.0))


def test_travel_times_follow_the_shortest_path():
    edges = [edge(1, 2), edge(2, 3), edge(1, 3, length=LOCAL_M_PER_MINUTE * 5)]
    times = travel_times(edges, [Start(1, 0.0)], 10, "motorbike")
    assert times == pytest.approx({1: 0.0, 2: 1.0, 3: 2.0})


def test_nodes_beyond_the_limit_are_left_out():
    assert set(travel_times([edge(1, 2), edge(2, 3)], [Start(1, 0.0)], 1.5, "motorbike")) == {1, 2}


def test_oneway_stops_a_motorbike_but_not_a_walker():
    edges = [edge(2, 1, oneway=True)]
    assert set(travel_times(edges, [Start(1, 0.0)], 60, "motorbike")) == {1}
    assert set(travel_times(edges, [Start(1, 0.0)], 60, "walk")) == {1, 2}


def test_mode_rules_close_roads():
    assert set(travel_times([edge(1, 2, motorbike=False)], [Start(1, 0.0)], 60, "motorbike")) == {1}
    assert set(travel_times([edge(1, 2, walk=False)], [Start(1, 0.0)], 60, "walk")) == {1}


def test_a_partly_reached_road_is_cut_at_the_time_limit():
    edges = [edge(1, 2)]
    segments = reached_segments(edges, {1: 0.0}, 0.25, "motorbike")
    assert len(segments) == 1
    assert segments[0][0] == (1.0, 0.0)
    assert segments[0][1] == pytest.approx((1.25, 0.0))


def test_a_road_reached_from_both_ends_is_covered_from_both_ends():
    segments = reached_segments([edge(1, 2)], {1: 0.0, 2: 0.0}, 0.25, "motorbike")
    assert sorted(segment[1][0] for segment in segments) == pytest.approx([1.25, 1.75])


def test_the_zone_is_always_a_valid_area():
    spike = shapely.Polygon([(0, 0), (1000, 0), (1000, 1000), (0.01, 1000), (0.01, 5000), (0, 5000)])
    area = to_geojson(spike, (107.0, 11.0))
    assert area["type"] in ("Polygon", "MultiPolygon")
    assert shapely.from_geojson(json.dumps(area)).is_valid
