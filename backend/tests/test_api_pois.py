import pytest

PREFIX = "/api/v1"


@pytest.fixture(autouse=True)
def require_pois(database_engine):
    with database_engine.connect() as connection:
        total = connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one()
    if total == 0:
        pytest.skip("pois not imported")


def test_pois_filter_by_category(client):
    response = client.get(f"{PREFIX}/pois", params={"category": "healthcare", "page_size": 50})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] > 0
    assert {item["category"] for item in body["items"]} == {"healthcare"}
    assert {"id", "name", "category", "subtype", "commune_code", "latitude", "longitude"} <= set(body["items"][0])


def test_pois_search_by_name(client):
    first = client.get(f"{PREFIX}/pois", params={"page_size": 200}).json()["items"]
    named = next(item for item in first if item["name"])
    response = client.get(f"{PREFIX}/pois", params={"q": named["name"][:6]})
    assert response.status_code == 200
    assert any(item["id"] == named["id"] for item in response.json()["items"])


def test_pois_rejects_unknown_category(client):
    assert client.get(f"{PREFIX}/pois", params={"category": "casino"}).status_code == 422


def test_geojson_pois_only_focus_province(client, database_engine):
    response = client.get(f"{PREFIX}/geojson/pois")
    assert response.status_code == 200
    collection = response.json()
    assert collection["type"] == "FeatureCollection"
    with database_engine.connect() as connection:
        total = connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one()
        outside = connection.exec_driver_sql(
            "SELECT count(*) FROM pois p, provinces v WHERE v.province_code = '75' AND NOT ST_Covers(v.geometry, p.geometry)"
        ).scalar_one()
    assert len(collection["features"]) == total
    assert outside == 0
    assert set(collection["features"][0]["properties"]) == {"id", "name", "category", "subtype", "commune_code"}


def test_geojson_pois_filter_by_category(client):
    response = client.get(f"{PREFIX}/geojson/pois", params={"category": "financial"})
    assert response.status_code == 200
    assert {f["properties"]["category"] for f in response.json()["features"]} == {"financial"}
