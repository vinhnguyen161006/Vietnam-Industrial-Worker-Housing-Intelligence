import pytest
from sqlalchemy import text

TEST_SOURCE = "TEST FIXTURE parks"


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
        point = "(SELECT ST_PointOnSurface(geometry) FROM provinces WHERE province_code = '75')"
        connection.execute(
            text(
                "INSERT INTO industrial_parks (park_code, province_code, name, status, area_ha, occupancy, location, source_id, confidence_level) "
                f"VALUES ('TEST-P1', '75', 'Test Park', 'operating', 250.5, 0.8, {point}, :source, 'B'), "
                f"('TEST-P2', '75', 'Planned Test Park', 'planned', 100, NULL, {point}, :source, 'C')"
            ),
            {"source": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO housing_projects (project_code, province_code, name, units, status, rent_vnd_month, location, source_id, confidence_level) "
                f"VALUES ('TEST-H1', '75', 'Test Housing', 400, 'operating', 1500000, {point}, :source, 'B')"
            ),
            {"source": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO rental_prices (province_code, unit_type, min_vnd, max_vnd, effective_date, source_id, confidence_level) "
                "VALUES ('75', 'test_lodging', 1000000, 2000000, '2024-06-01', :source, 'B')"
            ),
            {"source": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO province_workers (province_code, year, workers, out_of_province_share, source_id, confidence_level) "
                "VALUES ('75', 2024, 100000, 0.5, :source, 'B')"
            ),
            {"source": source_id},
        )
    yield
    with database_engine.begin() as connection:
        connection.execute(text("DELETE FROM province_workers WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM rental_prices WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM housing_projects WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM industrial_parks WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM data_sources WHERE id = :s"), {"s": source_id})


def test_list_parks_by_province_carries_source_and_confidence(client):
    body = client.get("/api/v1/parks", params={"province": "75"}).json()
    park = next(item for item in body["items"] if item["park_code"] == "TEST-P1")
    assert park["area_ha"] == 250.5
    assert park["occupancy"] == 0.8
    assert park["confidence_level"] == "B"
    assert park["source"]["source_name"] == TEST_SOURCE
    assert -90 <= park["latitude"] <= 90 and -180 <= park["longitude"] <= 180


def test_list_parks_filters_by_status(client):
    body = client.get("/api/v1/parks", params={"province": "75", "status": "planned"}).json()
    codes = {item["park_code"] for item in body["items"]}
    assert "TEST-P2" in codes and "TEST-P1" not in codes


def test_list_parks_rejects_bad_status_and_province(client):
    assert client.get("/api/v1/parks", params={"status": "closed"}).status_code == 422
    assert client.get("/api/v1/parks", params={"province": "abc"}).status_code == 422
    assert client.get("/api/v1/parks", params={"province": "99"}).status_code == 404


def test_read_park_and_not_found(client):
    assert client.get("/api/v1/parks/TEST-P1").json()["name"] == "Test Park"
    assert client.get("/api/v1/parks/NOPE-1").status_code == 404
    assert client.get("/api/v1/parks/bad code").status_code == 422


def test_housing_projects_list_and_commune_link_field(client):
    body = client.get("/api/v1/housing-projects", params={"province": "75"}).json()
    project = next(item for item in body["items"] if item["project_code"] == "TEST-H1")
    assert project["units"] == 400
    assert project["rent_vnd_month"] == 1500000
    assert project["source"]["source_name"] == TEST_SOURCE


def test_rental_prices_list(client):
    body = client.get("/api/v1/rental-prices", params={"province": "75"}).json()
    row = next(item for item in body["items"] if item["unit_type"] == "test_lodging")
    assert row["min_vnd"] <= row["max_vnd"]
    assert row["effective_date"] == "2024-06-01"


def test_province_workers_list(client):
    body = client.get("/api/v1/province-workers", params={"province": "75"}).json()
    row = next(item for item in body["items"] if item["source"]["source_name"] == TEST_SOURCE)
    assert row["workers"] == 100000
    assert row["out_of_province_share"] == 0.5


def test_park_geojson_features_are_points_with_properties(client):
    response = client.get("/api/v1/geojson/parks", params={"province": "75"})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    feature = next(f for f in response.json()["features"] if f["properties"]["park_code"] == "TEST-P1")
    assert feature["geometry"]["type"] == "Point"
    assert feature["properties"]["confidence_level"] == "B"


def test_housing_geojson_and_required_province(client):
    response = client.get("/api/v1/geojson/housing", params={"province": "75"})
    assert any(f["properties"]["project_code"] == "TEST-H1" for f in response.json()["features"])
    assert client.get("/api/v1/geojson/housing").status_code == 422
    assert client.get("/api/v1/geojson/parks", params={"province": "99"}).status_code == 404
