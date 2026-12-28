import pytest
from shapely.geometry import Point

from app.services.gap_validation import dedupe_points

PREFIX = "/api/v1"


def suggest(client, commune, group="cafe"):
    return client.get(f"{PREFIX}/communes/{commune}/suggestions", params={"group": group})


@pytest.mark.parametrize("commune", ["26041", "26020"])
def test_suggestions_are_ranked_places_inside_the_commune(client, database_engine, commune):
    body = suggest(client, commune).json()
    if body["candidates"] == 0:
        pytest.skip("points of interest not loaded")
    sites = body["sites"]
    assert 1 <= len(sites) <= 5
    assert [site["rank"] for site in sites] == list(range(1, len(sites) + 1))
    assert [site["score"] for site in sites] == sorted((site["score"] for site in sites), reverse=True)
    with database_engine.connect() as connection:
        for site in sites:
            point = Point(site["point"]["lng"], site["point"]["lat"])
            assert connection.exec_driver_sql(
                f"SELECT ST_Contains(geometry, ST_SetSRID(ST_GeomFromText('{point.wkt}'), 4326)) FROM communes WHERE commune_code = '{commune}'"
            ).scalar_one()
            assert site["poi_total"] >= 10
    assert len(dedupe_points([(site["point"]["lat"], site["point"]["lng"], "x") for site in sites], 395)) == len(sites)


def test_a_commune_with_thin_data_gets_no_suggestion(client, database_engine):
    with database_engine.connect() as connection:
        thin = connection.exec_driver_sql("SELECT c.commune_code FROM communes c LEFT JOIN pois p USING (commune_code) GROUP BY 1 ORDER BY count(p.id) LIMIT 1").scalar_one()
    body = suggest(client, thin).json()
    assert body["insufficient"] and body["sites"] == []


def test_suggestions_reject_unknown_input(client, database_engine):
    assert suggest(client, "99999").status_code == 404
    assert suggest(client, "26041", "nope").status_code == 422
