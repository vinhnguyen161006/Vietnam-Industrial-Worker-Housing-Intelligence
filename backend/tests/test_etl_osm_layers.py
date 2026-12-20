import geopandas as gpd
from shapely.geometry import LineString, Point, box

from app.etl.osm_layers import clip_lines, parse_other_tags, road_class


def test_parse_other_tags():
    assert parse_other_tags('"surface"=>"asphalt","lanes"=>"2"') == {"surface": "asphalt", "lanes": "2"}
    assert parse_other_tags(None) == {}
    assert parse_other_tags("") == {}


def test_road_class_mapping():
    assert road_class("motorway_link") == "major"
    assert road_class("primary") == "major"
    assert road_class("tertiary") == "secondary"
    assert road_class("residential") == "street"
    assert road_class("service") == "alley"
    assert road_class("footway") == "alley"
    assert road_class("proposed") is None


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

from app.etl.osm_layers import POI_CATEGORIES, poi_category


@pytest.mark.parametrize(
    "tags,expected",
    [
        ({"amenity": "school"}, ("education", "school")),
        ({"amenity": "pharmacy"}, ("health", "pharmacy")),
        ({"amenity": "atm"}, ("finance", "atm")),
        ({"amenity": "cafe"}, ("food", "cafe")),
        ({"shop": "supermarket"}, ("shopping", "supermarket")),
        ({"amenity": "marketplace"}, ("shopping", "marketplace")),
        ({"tourism": "hotel"}, ("accommodation", "hotel")),
        ({"amenity": "police"}, ("public", "police")),
        ({"amenity": "place_of_worship"}, ("religion", "place_of_worship")),
        ({"amenity": "fuel"}, ("transport", "fuel")),
        ({"highway": "bus_stop"}, ("transport", "bus_stop")),
        ({"leisure": "park"}, ("leisure", "park")),
        ({"tourism": "attraction"}, ("leisure", "attraction")),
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
