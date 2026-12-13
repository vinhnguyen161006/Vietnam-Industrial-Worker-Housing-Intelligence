from sqlalchemy import text

PROVINCE_GEOMETRY_TYPES = {"Polygon", "MultiPolygon"}
FEATURE_PROPERTIES = {
    "province_code",
    "province_name",
    "province_name_en",
    "unit_type",
    "population",
    "population_density",
    "label_point",
}


def test_list_returns_all_provinces_with_population(client, database_engine):
    response = client.get("/api/v1/provinces", params={"page_size": 100})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 34
    assert body["page"] == 1
    assert body["page_size"] == 100
    assert len(body["items"]) == 34
    assert all(item["population"] is not None for item in body["items"])


def test_list_search_by_english_name_selects_hanoi(client, database_engine):
    response = client.get("/api/v1/provinces", params={"q": "Hanoi"})
    assert response.status_code == 200
    assert [item["province_code"] for item in response.json()["items"]] == ["01"]


def test_list_rejects_zero_page_size_with_error_shape(client):
    response = client.get("/api/v1/provinces", params={"page_size": 0})
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"]


def test_detail_matches_database_row(client, database_engine):
    response = client.get("/api/v1/provinces/01")
    assert response.status_code == 200
    body = response.json()
    with database_engine.connect() as connection:
        row = connection.execute(
            text(
                "SELECT p.province_name, ps.population, ps.area_km2, ps.population_density "
                "FROM provinces p JOIN population_statistics ps ON ps.province_code = p.province_code "
                "WHERE p.province_code = '01'"
            )
        ).one()
    assert body["province_name"] == row.province_name
    assert body["population"] == row.population
    assert body["area_km2"] == float(row.area_km2)
    assert body["population_density"] == float(row.population_density)
    assert body["population_source"]["data_status"] == "derived"
    assert body["geometry_source"]["administrative_version"]


def test_detail_unknown_code_returns_404_error_shape(client, database_engine):
    response = client.get("/api/v1/provinces/99")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_detail_malformed_code_returns_422(client):
    response = client.get("/api/v1/provinces/abc")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_geojson_contains_34_valid_features(client, database_engine):
    response = client.get("/api/v1/geojson/provinces")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    collection = response.json()
    assert collection["type"] == "FeatureCollection"
    assert len(collection["features"]) == 34
    for feature in collection["features"]:
        assert feature["geometry"]["type"] in PROVINCE_GEOMETRY_TYPES
        assert FEATURE_PROPERTIES <= feature["properties"].keys()


def test_geojson_rejects_tolerance_out_of_range(client):
    response = client.get("/api/v1/geojson/provinces", params={"tolerance": 1})
    assert response.status_code == 422


def test_data_sources_lists_imported_sources(client, database_engine):
    response = client.get("/api/v1/data-sources")
    assert response.status_code == 200
    sources = [source for source in response.json() if source["data_status"] != "mock"]
    assert len(sources) >= 4
    assert {source["data_status"] for source in sources} <= {"derived", "official"}
