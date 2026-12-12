EXPECTED_PATHS = {
    "/api/v1/health",
    "/api/v1/provinces",
    "/api/v1/provinces/{province_code}",
    "/api/v1/population",
    "/api/v1/population/rankings",
    "/api/v1/population/statistics",
    "/api/v1/dashboard/overview",
    "/api/v1/decision-support/rankings",
    "/api/v1/decision-support/compare",
    "/api/v1/geojson/provinces",
    "/api/v1/data-sources",
}
FRONTEND_ORIGIN = "http://localhost:5173"


def test_openapi_lists_every_endpoint(client):
    paths = client.get("/openapi.json").json()["paths"]
    assert EXPECTED_PATHS <= set(paths)
    assert "post" in paths["/api/v1/decision-support/compare"]


def test_health_reports_ok_when_database_is_up(client, database_engine):
    body = client.get("/api/v1/health").json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["postgis_version"]


def test_provinces_pages_are_disjoint_and_complete(client, database_engine):
    first = client.get("/api/v1/provinces", params={"page": 1, "page_size": 10}).json()
    second = client.get("/api/v1/provinces", params={"page": 2, "page_size": 10}).json()
    last = client.get("/api/v1/provinces", params={"page": 4, "page_size": 10}).json()
    assert first["total"] == second["total"] == last["total"] == 34
    assert len(first["items"]) == 10
    assert len(second["items"]) == 10
    assert len(last["items"]) == 4
    codes_first = {item["province_code"] for item in first["items"]}
    codes_second = {item["province_code"] for item in second["items"]}
    assert codes_first.isdisjoint(codes_second)


def test_page_size_above_limit_is_rejected(client):
    response = client.get("/api/v1/population", params={"page_size": 101})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_rankings_limit_zero_is_rejected(client):
    response = client.get("/api/v1/population/rankings", params={"limit": 0})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_unknown_route_returns_error_shape(client):
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_wrong_method_returns_405_error_shape(client):
    response = client.delete("/api/v1/provinces")
    assert response.status_code == 405
    assert response.json()["error"]["code"] == "method_not_allowed"


def test_cors_allows_frontend_origin(client):
    response = client.options(
        "/api/v1/provinces",
        headers={"Origin": FRONTEND_ORIGIN, "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == FRONTEND_ORIGIN


def test_cors_rejects_unknown_origin(client):
    response = client.options(
        "/api/v1/provinces",
        headers={"Origin": "http://unknown.test", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in response.headers


def test_data_sources_expose_provenance(client, database_engine):
    items = client.get("/api/v1/data-sources").json()
    assert items
    for item in items:
        assert item["source_url"].startswith("http")
        assert item["statistical_year"]
        assert item["data_status"] in {"official", "derived", "mock"}
