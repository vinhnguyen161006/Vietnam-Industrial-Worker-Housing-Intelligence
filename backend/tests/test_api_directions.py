import pytest
from shapely.geometry import Point, shape

PREFIX = "/api/v1"
A = {"lat": 10.95, "lng": 106.85}
B = {"lat": 10.93, "lng": 107.24}


@pytest.fixture
def graph(database_engine):
    with database_engine.connect() as connection:
        if not connection.exec_driver_sql("SELECT count(*) FROM road_edges").scalar_one():
            pytest.skip("road graph not loaded")


def route(client, start, end, mode="motorbike"):
    return client.post(f"{PREFIX}/spatial/route", json={"start": start, "end": end, "mode": mode})


def test_a_route_joins_both_places_along_the_road(client, graph):
    body = route(client, A, B).json()
    line = shape(body["line"])
    straight = 42.7
    assert straight < body["distance_m"] / 1000 < straight * 1.6
    assert Point(line.coords[0]).distance(Point(A["lng"], A["lat"])) < 0.003
    assert Point(line.coords[-1]).distance(Point(B["lng"], B["lat"])) < 0.003
    assert len(line.coords) > 200
    assert sum(step["distance_m"] for step in body["steps"]) == pytest.approx(body["distance_m"], rel=0.02)
    assert any(step["name"] for step in body["steps"])


def test_walking_and_riding_differ(client, graph):
    near = {"lat": 10.957, "lng": 106.843}
    walk, ride = route(client, A, near, "walk").json(), route(client, A, near).json()
    assert walk["minutes"] > ride["minutes"] > 0


def test_two_places_on_the_same_road(client, graph, database_engine):
    with database_engine.connect() as connection:
        row = connection.exec_driver_sql(
            "SELECT ST_Y(a), ST_X(a), ST_Y(b), ST_X(b), length_m FROM (SELECT ST_LineInterpolatePoint(geometry, 0.3) a, ST_LineInterpolatePoint(geometry, 0.7) b, length_m "
            "FROM road_edges WHERE walk AND length_m BETWEEN 1000 AND 1500 ORDER BY id LIMIT 1) x"
        ).one()
    body = route(client, {"lat": row[0], "lng": row[1]}, {"lat": row[2], "lng": row[3]}, "walk").json()
    assert body["distance_m"] == pytest.approx(row[4] * 0.4, rel=0.15)


def test_route_rejects_places_far_away_and_unknown_modes(client, graph):
    assert route(client, A, {"lat": 21.0, "lng": 105.8}).status_code == 422
    assert route(client, A, B, "car").status_code == 422


def test_a_place_far_from_any_road_is_reached_on_foot(client, graph):
    body = route(client, A, {"lat": 11.45, "lng": 107.35}, "walk").json()
    assert body["access_m"] > 300 and body["distance_m"] > 0


def test_a_place_just_outside_the_province_is_reached(client, graph):
    assert route(client, A, {"lat": 10.776, "lng": 106.701}).json()["distance_m"] > 20000


def test_every_pair_of_places_in_the_province_is_joined(client, graph, database_engine):
    with database_engine.connect() as connection:
        rows = connection.exec_driver_sql(
            "SELECT ST_Y(point), ST_X(point) FROM (SELECT (ST_Dump(ST_GeneratePoints(geometry, 16, 7))).geom AS point FROM provinces WHERE province_code = '75') x"
        ).all()
    places = [{"lat": row[0], "lng": row[1]} for row in rows]
    for start, end in zip(places[::2], places[1::2], strict=True):
        for mode in ("walk", "motorbike"):
            response = route(client, start, end, mode)
            assert response.status_code == 200, (start, end, mode, response.text)
