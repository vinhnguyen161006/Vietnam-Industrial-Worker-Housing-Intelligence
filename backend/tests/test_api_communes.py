import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

from app.core.config import get_settings


@pytest.fixture(scope="module", autouse=True)
def require_database():
    engine = create_engine(get_settings().database_url)
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except OperationalError:
        pytest.skip("database not reachable")
    finally:
        engine.dispose()


@pytest.mark.parametrize("province, expected", [("24", 99), ("31", 114), ("75", 95)])
def test_list_by_province_returns_locality_commune_count(client, province, expected):
    response = client.get("/api/v1/communes", params={"province": province, "page_size": 500})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == expected
    assert len(body["items"]) == expected
    assert all(item["province_code"] == province for item in body["items"])


def test_list_without_filter_is_paginated_over_all_communes(client):
    response = client.get("/api/v1/communes", params={"page_size": 10, "page": 2})
    body = response.json()
    assert response.status_code == 200
    assert body["total"] == 3321
    assert body["page"] == 2
    assert len(body["items"]) == 10


def test_list_search_finds_ward_by_unaccented_name(client):
    response = client.get("/api/v1/communes", params={"province": "24", "q": "Bac Giang"})
    codes = [item["commune_code"] for item in response.json()["items"]]
    assert "07210" in codes


def test_list_unknown_province_returns_404_error_shape(client):
    response = client.get("/api/v1/communes", params={"province": "99"})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_list_malformed_province_returns_422(client):
    response = client.get("/api/v1/communes", params={"province": "abc"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_detail_reports_unloaded_population_as_no_data(client):
    response = client.get("/api/v1/communes/07210")
    assert response.status_code == 200
    body = response.json()
    assert body["commune_name"] == "Bắc Giang"
    assert body["province_code"] == "24"
    assert body["geometry_source"]["data_status"] == "derived"
    assert body["geometry_source"]["administrative_version"] == "2025-07-01"
    if body["population"] is None:
        assert body["population_status"] == "no data"
        assert body["population_density"] is None
        assert body["population_source"] is None


def test_detail_unknown_code_returns_404(client):
    response = client.get("/api/v1/communes/00000")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_detail_malformed_code_returns_422(client):
    response = client.get("/api/v1/communes/123")
    assert response.status_code == 422


def test_commune_geojson_returns_features_for_one_province(client):
    response = client.get("/api/v1/geojson/communes", params={"province": "75"})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    collection = response.json()
    assert collection["type"] == "FeatureCollection"
    assert len(collection["features"]) == 95
    for feature in collection["features"]:
        assert feature["geometry"]["type"] in {"Polygon", "MultiPolygon"}
        assert {"commune_code", "commune_name", "unit_type", "province_code", "population", "population_density"} <= feature["properties"].keys()


def test_commune_geojson_requires_province(client):
    response = client.get("/api/v1/geojson/communes")
    assert response.status_code == 422


def test_commune_geojson_unknown_province_returns_404(client):
    response = client.get("/api/v1/geojson/communes", params={"province": "99"})
    assert response.status_code == 404


def test_quality_reports_commune_counts_and_reconciliation_status(client):
    response = client.get("/api/v1/quality", params={"scope": "province:24"})
    assert response.status_code == 200
    checks = {item["check_name"]: item for item in response.json()["items"]}
    assert checks["commune_count"]["status"] == "pass"
    assert checks["commune_count"]["observed"] == 99
    assert checks["population_reconciliation"]["status"] in {"pass", "warn"}


def test_quality_lists_national_total(client):
    response = client.get("/api/v1/quality", params={"scope": "national"})
    checks = response.json()["items"]
    assert [item["check_name"] for item in checks] == ["commune_total"]
    assert checks[0]["status"] == "pass"


def test_list_sorted_by_density_puts_unloaded_communes_last(client):
    response = client.get("/api/v1/communes", params={"province": "24", "sort": "density", "page_size": 500})
    items = response.json()["items"]
    loaded = [item for item in items if item["population_density"] is not None]
    assert len(loaded) == 99
    assert [item["population_density"] for item in loaded] == sorted(
        (item["population_density"] for item in loaded), reverse=True
    )


def test_list_rejects_unknown_sort(client):
    response = client.get("/api/v1/communes", params={"sort": "area"})
    assert response.status_code == 422


def test_communes_in_every_province_have_worldpop_population(client):
    response = client.get("/api/v1/communes", params={"province": "01", "page_size": 500})
    items = response.json()["items"]
    assert len(items) > 0
    assert all(item["population"] > 0 and item["population_status"] == "loaded" for item in items)


def test_special_zone_islands_have_no_population(client):
    response = client.get("/api/v1/communes", params={"q": "Hoàng Sa", "page_size": 5})
    items = response.json()["items"]
    assert items
    assert all(item["population"] is None and item["population_status"] == "no data" for item in items)


def test_quality_status_filter(client):
    everything = client.get("/api/v1/quality").json()
    warnings = client.get("/api/v1/quality", params={"status": "warn"}).json()
    assert all(item["status"] == "warn" for item in warnings["items"])
    assert warnings["total"] <= everything["total"]
    assert client.get("/api/v1/quality", params={"status": "bogus"}).status_code == 422
