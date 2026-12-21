import geopandas as gpd
from shapely.geometry import LineString, Point, box

from app.etl.osm_layers import clip_lines, parse_other_tags, road_class


def test_parse_other_tags():
    assert parse_other_tags('"surface"=>"asphalt","lanes"=>"2"') == {"surface": "asphalt", "lanes": "2"}
    assert parse_other_tags(None) == {}
    assert parse_other_tags("") == {}


def test_road_class_mapping():
    assert road_class("motorway_link") == "national"
    assert road_class("trunk") == "national"
    assert road_class("primary") == "provincial"
    assert road_class("secondary") == "provincial"
    assert road_class("tertiary") == "inter_commune"
    assert road_class("unclassified") == "inter_commune"
    assert road_class("residential") == "local"
    assert road_class("service") == "alley"
    assert road_class("footway") == "alley"
    assert road_class("proposed") is None


def test_road_class_uses_ref_prefix():
    assert road_class("primary", "QL1A") == "national"
    assert road_class("secondary", "ĐT768") == "provincial"
    assert road_class("tertiary", "DT 767") == "provincial"
    assert road_class("residential", "QL51") == "national"
    assert road_class("service", "QL51") == "alley"
    assert road_class("primary", "xyz") == "provincial"


def test_clip_keeps_only_inside_province():
    area = box(0, 0, 10, 10)
    frame = gpd.GeoDataFrame(
        {"osm_id": [1, 2, 3], "name": ["in", "cross", "out"]},
        geometry=[LineString([(1, 1), (2, 2)]), LineString([(5, 5), (15, 5)]), LineString([(20, 20), (21, 21)])],
        crs="EPSG:4326",
    )
    clipped = clip_lines(frame, area)
    assert sorted(clipped["osm_id"]) == [1, 2]
    assert clipped.geometry.within(area.buffer(1e-9)).all()
    assert all(geometry.geom_type == "LineString" for geometry in clipped.geometry)


def test_clip_explodes_multilinestrings():
    area = box(0, 0, 10, 10)
    frame = gpd.GeoDataFrame(
        {"osm_id": [1]},
        geometry=[LineString([(-5, 5), (5, 5), (5, -5), (15, -5), (15, 8)]).union(LineString([(1, 1), (2, 1)]))],
        crs="EPSG:4326",
    )
    clipped = clip_lines(frame, area)
    assert len(clipped) >= 1
    assert all(geometry.geom_type == "LineString" for geometry in clipped.geometry)
    assert not any(isinstance(geometry, Point) for geometry in clipped.geometry)


import pytest

from app.etl.osm_layers import POI_CATEGORIES, poi_category, poi_classification


@pytest.mark.parametrize(
    "tags,expected",
    [
        ({"amenity": "school"}, ("education", "school")),
        ({"amenity": "pharmacy"}, ("healthcare", "pharmacy")),
        ({"amenity": "atm"}, ("financial", "atm")),
        ({"amenity": "cafe"}, ("food", "cafe")),
        ({"shop": "supermarket"}, ("commercial", "supermarket")),
        ({"amenity": "marketplace"}, ("commercial", "marketplace")),
        ({"tourism": "hotel"}, ("accommodation", "hotel")),
        ({"amenity": "police"}, ("public_services", "police")),
        ({"amenity": "place_of_worship"}, ("religion", "place_of_worship")),
        ({"amenity": "fuel"}, ("transportation", "fuel")),
        ({"highway": "bus_stop"}, ("transportation", "bus_stop")),
        ({"leisure": "park"}, ("public_services", "park")),
        ({"tourism": "attraction"}, ("public_services", "attraction")),
        ({"railway": "station"}, ("transportation", "station")),
        ({"aeroway": "aerodrome"}, ("transportation", "aerodrome")),
    ],
)
def test_poi_category_mapping(tags, expected):
    assert poi_category(tags) == expected
    assert expected[0] in POI_CATEGORIES


@pytest.mark.parametrize(
    "tags",
    [{"office": "company"}, {"craft": "carpenter"}, {"man_made": "works"}, {"amenity": "bench"}, {}],
)
def test_poi_category_excludes_company_and_unknown_tags(tags):
    assert poi_category(tags) is None


def test_industrial_cluster_is_an_industrial_poi_but_a_park_is_not():
    assert poi_classification({"landuse": "industrial"}, "Cụm công nghiệp Tân An") == ("industrial", "industrial_cluster")
    assert poi_classification({"landuse": "industrial"}, "Nhà máy Epsilon") is None
    assert poi_classification({"amenity": "school"}, "Trường A") == ("education", "school")
