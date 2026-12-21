import pytest
from sqlalchemy import text

PREFIX = "/api/v1"
TEST_SOURCE = "TEST FIXTURE companies"
POINT = "(SELECT ST_PointOnSurface(geometry) FROM communes WHERE province_code = '75' ORDER BY commune_code LIMIT 1)"


@pytest.fixture(scope="module", autouse=True)
def fixture_rows(database_engine):
    with database_engine.begin() as connection:
        source_id = connection.execute(
            text(
                "INSERT INTO data_sources (source_name, publisher, source_url, data_description, statistical_year, "
                "administrative_version, collection_date, license, file_format, data_status, confidence_level) "
                "VALUES (:name, 'test', 'https://example.test', 'fixture', 2025, '2025-07-01', CURRENT_DATE, NULL, 'CSV', 'derived', 'B') "
                "RETURNING id"
            ),
            {"name": TEST_SOURCE},
        ).scalar_one()
        for name, park in (("Test Company One", "TEST-PARK"), ("Test Company Two", None)):
            connection.execute(
                text(
                    "INSERT INTO companies (name, industry, park_code, origin, location_precision, geometry, source_url, access_date, source_id, confidence_level) "
                    f"VALUES (:name, 'Test', :park, 'manual', 'exact', {POINT}, 'https://example.test', CURRENT_DATE, :source, 'B')"
                ),
                {"name": name, "park": park, "source": source_id},
            )
    yield
    with database_engine.begin() as connection:
        connection.execute(text("DELETE FROM companies WHERE source_id IN (SELECT id FROM data_sources WHERE source_name = :name)"), {"name": TEST_SOURCE})
        connection.execute(text("DELETE FROM data_sources WHERE source_name = :name"), {"name": TEST_SOURCE})


def test_companies_filter_by_park(client):
    response = client.get(f"{PREFIX}/companies", params={"park": "TEST-PARK"})
    assert response.status_code == 200
    body = response.json()
    assert [item["name"] for item in body["items"]] == ["Test Company One"]
    assert body["items"][0]["location_precision"] == "exact"
    assert {"id", "name", "industry", "park_code", "commune_code", "origin", "latitude", "longitude"} <= set(body["items"][0])


def test_companies_search_by_name(client):
    response = client.get(f"{PREFIX}/companies", params={"q": "company two"})
    assert [item["name"] for item in response.json()["items"]] == ["Test Company Two"]


def test_companies_rejects_bad_park_code(client):
    assert client.get(f"{PREFIX}/companies", params={"park": "bad code!"}).status_code == 422


def test_geojson_companies_includes_fixture_and_stays_inside_province(client, database_engine):
    response = client.get(f"{PREFIX}/geojson/companies")
    assert response.status_code == 200
    features = response.json()["features"]
    assert {"Test Company One", "Test Company Two"} <= {f["properties"]["name"] for f in features}
    assert set(features[0]["properties"]) == {"id", "name", "industry", "industry_code", "park_code", "commune_code", "origin", "location_type", "location_precision"}
    with database_engine.connect() as connection:
        outside = connection.exec_driver_sql(
            "SELECT count(*) FROM companies c, provinces v WHERE v.province_code = '75' AND NOT ST_Covers(v.geometry, c.geometry)"
        ).scalar_one()
    assert outside == 0
