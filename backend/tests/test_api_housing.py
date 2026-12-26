import pytest
from sqlalchemy import text

TEST_SOURCE = "TEST FIXTURE housing"


@pytest.fixture(scope="module", autouse=True)
def fixture_rows(database_engine):
    with database_engine.begin() as connection:
        source_id = connection.execute(
            text(
                "INSERT INTO data_sources (source_name, publisher, source_url, data_description, statistical_year, "
                "administrative_version, collection_date, license, file_format, data_status) "
                "VALUES (:name, 'test', 'https://example.test', 'fixture', 2025, '2025-07-01', CURRENT_DATE, NULL, 'CSV', 'derived') "
                "RETURNING id"
            ),
            {"name": TEST_SOURCE},
        ).scalar_one()
        point = "(SELECT ST_PointOnSurface(geometry) FROM provinces WHERE province_code = '75')"
        connection.execute(
            text(
                "INSERT INTO housing_projects (project_code, province_code, name, units, status, rent_vnd_month, location, source_id) "
                f"VALUES ('TEST-H1', '75', 'Test Housing', 400, 'operating', 1500000, {point}, :source)"
            ),
            {"source": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO rental_prices (province_code, unit_type, min_vnd, max_vnd, effective_date, source_id) "
                "VALUES ('75', 'test_lodging', 1000000, 2000000, '2024-06-01', :source)"
            ),
            {"source": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO province_workers (province_code, year, workers, out_of_province_share, source_id) "
                "VALUES ('75', 2024, 100000, 0.5, :source)"
            ),
            {"source": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO housing_stock (province_code, category, year, value, unit, source_id) "
                "VALUES ('75', 'rental_rooms', 2024, 1234, 'rooms', :source)"
            ),
            {"source": source_id},
        )
    yield
    with database_engine.begin() as connection:
        connection.execute(text("DELETE FROM housing_stock WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM province_workers WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM rental_prices WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM housing_projects WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM data_sources WHERE id = :s"), {"s": source_id})


def test_housing_projects_list(client):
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


def test_housing_stock_list(client):
    body = client.get("/api/v1/housing-stock", params={"province": "75"}).json()
    row = next(item for item in body["items"] if item["source"]["source_name"] == TEST_SOURCE)
    assert row["category"] == "rental_rooms"
    assert row["value"] == 1234
    assert row["unit"] == "rooms"


def test_housing_geojson_and_required_province(client):
    response = client.get("/api/v1/geojson/housing", params={"province": "75"})
    assert any(f["properties"]["project_code"] == "TEST-H1" for f in response.json()["features"])
    assert client.get("/api/v1/geojson/housing").status_code == 422
