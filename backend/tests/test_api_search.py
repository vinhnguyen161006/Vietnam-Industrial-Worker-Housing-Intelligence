import pytest

PREFIX = "/api/v1"


@pytest.fixture
def imported(database_engine):
    with database_engine.connect() as connection:
        if connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one() == 0:
            pytest.skip("pois not imported")
    return database_engine


def test_search_finds_communes_without_accents(client, imported):
    items = client.get(f"{PREFIX}/search", params={"q": "bien hoa", "types": "commune"}).json()["items"]
    assert items and all(item["type"] == "commune" for item in items)
    assert any(item["name"].startswith("Biên Ho") for item in items)
    assert all(item["point"] for item in items)


def test_search_limits_each_type_and_groups(client, imported):
    items = client.get(f"{PREFIX}/search", params={"q": "an"}).json()["items"]
    for kind in {item["type"] for item in items}:
        assert len([item for item in items if item["type"] == kind]) <= 8


def test_search_types_filter(client, imported):
    items = client.get(f"{PREFIX}/search", params={"q": "a", "types": ["poi", "road"]}).json()["items"]
    assert {item["type"] for item in items} <= {"poi", "road"}


def test_search_rejects_empty_query_and_unknown_type(client):
    assert client.get(f"{PREFIX}/search", params={"q": ""}).status_code == 422
    assert client.get(f"{PREFIX}/search", params={"q": "a", "types": "park"}).status_code == 422


def test_search_wildcards_are_literal(client, imported):
    items = client.get(f"{PREFIX}/search", params={"q": "%"}).json()["items"]
    assert all("%" in item["name"] for item in items)


def test_map_layers_counts_match_tables(client, imported):
    layers = {item["id"]: item for item in client.get(f"{PREFIX}/map/layers").json()}
    assert set(layers) == {"boundaries", "roads", "pois", "population", "companies", "parks", "housing"}
    with imported.connect() as connection:
        assert layers["pois"]["records"] == connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one()
        assert layers["roads"]["records"] == connection.exec_driver_sql("SELECT count(*) FROM roads").scalar_one()
        assert layers["companies"]["records"] == connection.exec_driver_sql("SELECT count(*) FROM companies").scalar_one()


def test_poi_detail_filters_and_bbox(client, imported):
    page = client.get(f"{PREFIX}/pois", params={"category": "education", "page_size": 5}).json()
    assert page["items"] and all(item["category"] == "education" for item in page["items"])
    first = page["items"][0]
    assert first["source_name"] and first["source_date"]
    detail = client.get(f"{PREFIX}/pois/{first['id']}").json()
    assert detail["id"] == first["id"]
    around = f"{first['longitude'] - 0.001},{first['latitude'] - 0.001},{first['longitude'] + 0.001},{first['latitude'] + 0.001}"
    inside = client.get(f"{PREFIX}/pois", params={"bbox": around, "page_size": 500}).json()
    assert first["id"] in [item["id"] for item in inside["items"]]
    assert client.get(f"{PREFIX}/pois", params={"bbox": "1,2,3"}).status_code == 422
    assert client.get(f"{PREFIX}/pois/0").status_code == 404


def test_company_detail_and_industry_filter(client, imported):
    page = client.get(f"{PREFIX}/companies", params={"industry": "manufacturing", "page_size": 3}).json()
    assert page["total"] > 0 and all(item["industry_code"] == "manufacturing" for item in page["items"])
    item = page["items"][0]
    detail = client.get(f"{PREFIX}/companies/{item['id']}").json()
    assert detail["tax_code"] is None
    assert detail["source_url"]
    collection = client.get(f"{PREFIX}/geojson/companies", params={"industry": "manufacturing"}).json()
    assert len(collection["features"]) == page["total"]
    assert client.get(f"{PREFIX}/companies/0").status_code == 404


def test_road_detail(client, imported):
    with imported.connect() as connection:
        road_id = connection.exec_driver_sql("SELECT id FROM roads WHERE name IS NOT NULL AND road_class = 'national' LIMIT 1").scalar_one()
    body = client.get(f"{PREFIX}/roads/{road_id}").json()
    assert body["road_class"] == "national" and body["communes"] and body["source_name"]
    assert client.get(f"{PREFIX}/roads/0").status_code == 404
