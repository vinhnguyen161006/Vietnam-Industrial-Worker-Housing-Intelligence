import geopandas as gpd
import pytest
from shapely.geometry import LineString

from app.etl.osm_layers import travel_rules
from app.etl.road_graph import build_edges, keep_connected

METRE = 1 / 111195


def roads(*rows):
    records = [{"road_class": "local", "oneway": 0, "motorbike": True, "walk": True, "name": None, "ref": None, **row} for row in rows]
    return gpd.GeoDataFrame(records, geometry="geometry", crs="EPSG:4326")


def line(*points):
    return LineString([(107 + x * METRE, 0 + y * METRE) for x, y in points])


def test_roads_are_split_at_shared_vertices():
    edges = build_edges(roads({"geometry": line((0, 0), (100, 0), (200, 0))}, {"geometry": line((100, 0), (100, 50))}))
    assert len(edges) == 3
    assert sorted(round(value) for value in edges["length_m"]) == [50, 100, 100]
    assert len(set(edges["source_node"]) | set(edges["target_node"])) == 4


def test_crossing_roads_without_a_shared_vertex_stay_apart():
    edges = build_edges(roads({"geometry": line((0, 0), (200, 0))}, {"geometry": line((100, -50), (100, 50))}))
    assert len(edges) == 2
    assert not {edges["source_node"][0], edges["target_node"][0]} & {edges["source_node"][1], edges["target_node"][1]}


def test_length_and_geometry_follow_the_road():
    edges = build_edges(roads({"geometry": line((0, 0), (0, 100), (100, 100))}))
    assert edges["length_m"][0] == pytest.approx(200, rel=0.01)
    assert len(edges.geometry[0].coords) == 3


def test_reverse_oneway_is_stored_in_driving_direction():
    edges = build_edges(roads({"geometry": line((0, 0), (100, 0)), "oneway": -1}))
    assert bool(edges["oneway"][0])
    assert edges.geometry[0].coords[0][0] > edges.geometry[0].coords[1][0]


def test_only_roads_joined_to_the_largest_network_are_kept():
    data = roads({"geometry": line((0, 0), (100, 0))}, {"geometry": line((900, 0), (1000, 0), (1100, 0))}, {"geometry": line((1000, 0), (1000, 90))})
    assert len(keep_connected(build_edges(data))) == 3


def test_a_dead_end_oneway_road_is_closed_to_motorbikes_but_not_to_walkers():
    data = roads({"geometry": line((0, 0), (100, 0), (200, 0))}, {"geometry": line((100, 0), (100, 90)), "oneway": 1})
    edges = keep_connected(build_edges(data))
    assert edges["walk"].all()
    assert edges.loc[edges["oneway"], "motorbike"].tolist() == [False]
    assert edges.loc[~edges["oneway"], "motorbike"].all()


def test_an_edge_is_named_after_its_street_or_route_number():
    data = roads({"geometry": line((0, 0), (100, 0)), "name": "A"}, {"geometry": line((0, 0), (0, 100)), "ref": "QL1"}, {"geometry": line((0, 0), (50, 100))})
    assert build_edges(data)["name"].fillna("").tolist() == ["A", "QL1", ""]


def test_travel_rules():
    assert travel_rules("motorway", {}) == (1, False, False)
    assert travel_rules("footway", {}) == (0, False, True)
    assert travel_rules("residential", {"oneway": "yes"}) == (1, True, True)
    assert travel_rules("residential", {"oneway": "-1"}) == (-1, True, True)
    assert travel_rules("primary", {"junction": "roundabout"}) == (1, True, True)
    assert travel_rules("trunk", {"motorcycle": "no"}) == (0, False, True)
    assert travel_rules("service", {"access": "no"}) == (0, False, False)
