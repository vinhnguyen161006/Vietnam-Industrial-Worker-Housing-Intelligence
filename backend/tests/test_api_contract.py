EXPECTED_PATHS = {
    "/api/v1/health",
    "/api/v1/communes",
    "/api/v1/communes/{commune_code}",
    "/api/v1/communes/{commune_code}/statistics",
    "/api/v1/parks",
    "/api/v1/pois",
    "/api/v1/companies",
    "/api/v1/analytics/overview",
    "/api/v1/analytics/population",
    "/api/v1/analytics/poi",
    "/api/v1/analytics/business",
    "/api/v1/analytics/compare",
    "/api/v1/search",
    "/api/v1/map/layers",
    "/api/v1/pois/{poi_id}",
    "/api/v1/companies/{company_id}",
    "/api/v1/roads/{road_id}",
    "/api/v1/spatial/buffer",
    "/api/v1/spatial/density",
    "/api/v1/spatial/market-gap",
    "/api/v1/datasets",
    "/api/v1/datasets/{dataset_id}/quality",
    "/api/v1/datasets/{dataset_id}/history",
    "/api/v1/geojson/provinces",
    "/api/v1/geojson/communes",
    "/api/v1/geojson/pois",
    "/api/v1/geojson/companies",
    "/api/v1/tiles/roads/{z}/{x}/{y}.pbf",
    "/api/v1/data-sources",
    "/api/v1/demand",
    "/api/v1/score",
    "/api/v1/sensitivity",
    "/api/v1/housing-projects",
    "/api/v1/rental-prices",
    "/api/v1/province-workers",
    "/api/v1/geojson/housing",
    "/api/v1/communes/{commune_code}/breakdown",
    "/api/v1/communes/{commune_code}/nearest-park",
}
REMOVED_PATHS = {
    "/api/v1/auth/google",
    "/api/v1/auth/me",
    "/api/v1/datasets/import",
    "/api/v1/pois/{poi_id}/verify",
    "/api/v1/companies/{company_id}/verify",
    "/api/v1/market/summary",
    "/api/v1/communes/{commune_code}/market",
    "/api/v1/provinces",
    "/api/v1/population",
    "/api/v1/dashboard/overview",
    "/api/v1/demand/provinces",
    "/api/v1/decision-support/rankings",
}
FRONTEND_ORIGIN = "http://localhost:5173"


def test_openapi_lists_every_endpoint(client):
    paths = client.get("/openapi.json").json()["paths"]
    assert EXPECTED_PATHS <= set(paths)
    assert not REMOVED_PATHS & set(paths)


def test_health_reports_ok_when_database_is_up(client, database_engine):
    body = client.get("/api/v1/health").json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["postgis_version"]


def test_page_size_above_limit_is_rejected(client):
    response = client.get("/api/v1/communes", params={"page_size": 501})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_unknown_route_returns_error_shape(client):
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_wrong_method_returns_405_error_shape(client):
    response = client.delete("/api/v1/communes")
    assert response.status_code == 405
    assert response.json()["error"]["code"] == "method_not_allowed"


def test_cors_allows_frontend_origin(client):
    response = client.options(
        "/api/v1/communes",
        headers={"Origin": FRONTEND_ORIGIN, "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == FRONTEND_ORIGIN


def test_cors_rejects_unknown_origin(client):
    response = client.options(
        "/api/v1/communes",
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
