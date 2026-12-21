import pytest

PREFIX = "/api/v1"


@pytest.fixture
def park_code(database_engine):
    with database_engine.connect() as connection:
        code = connection.exec_driver_sql("SELECT park_code FROM industrial_parks ORDER BY park_code LIMIT 1").scalar_one_or_none()
    if code is None:
        pytest.skip("parks not imported")
    return code


def buffer(client, center, radius):
    return client.post(f"{PREFIX}/spatial/buffer", json={"center": center, "radius_km": radius})


def test_buffer_one_km_is_subset_of_five(client, park_code):
    small = buffer(client, {"park_code": park_code}, 1).json()
    large = buffer(client, {"park_code": park_code}, 5).json()
    assert {item["id"] for item in small["pois"]} <= {item["id"] for item in large["pois"]}
    assert {item["id"] for item in small["companies"]} <= {item["id"] for item in large["companies"]}
    assert small["poi_total"] <= large["poi_total"] and small["company_total"] <= large["company_total"]
    assert all(item["distance_m"] <= 1000 for item in small["pois"])
    assert large["population_method"] == "area_weighted"
    assert large["estimated_population"] >= small["estimated_population"] >= 0


def test_buffer_population_share_is_bounded(client, park_code):
    body = buffer(client, {"park_code": park_code}, 10).json()
    assert body["communes"] and all(0 < item["area_share"] <= 1 for item in body["communes"])
    assert body["polygon"]["type"] == "Polygon"


def test_buffer_center_variants(client, park_code, database_engine):
    with database_engine.connect() as connection:
        poi_id = connection.exec_driver_sql("SELECT id FROM pois LIMIT 1").scalar_one()
        company_id = connection.exec_driver_sql("SELECT id FROM companies LIMIT 1").scalar_one()
    assert buffer(client, {"poi_id": poi_id}, 3).status_code == 200
    assert buffer(client, {"company_id": company_id}, 3).status_code == 200
    assert buffer(client, {"point": {"lat": 10.95, "lng": 106.85}}, 3).status_code == 200


def test_buffer_rejects_bad_requests(client, park_code):
    assert buffer(client, {}, 3).status_code == 422
    assert buffer(client, {"park_code": park_code, "poi_id": 1}, 3).status_code == 422
    assert buffer(client, {"park_code": park_code}, 2).status_code == 422
    assert buffer(client, {"park_code": "NOPE"}, 3).status_code == 404
    assert buffer(client, {"point": {"lat": 21.0, "lng": 105.8}}, 3).status_code == 422


def test_density_metrics(client, park_code):
    for metric in ("population", "poi", "business"):
        body = client.post(f"{PREFIX}/spatial/density", json={"metric": metric}).json()
        assert body["rows"] and body["rows"][0]["value"] >= body["rows"][-1]["value"]
        assert body["breaks"] == sorted(body["breaks"])
    assert client.post(f"{PREFIX}/spatial/density", json={"metric": "other"}).status_code == 422


def test_market_gap_ranking_and_weights(client, park_code, database_engine):
    with database_engine.connect() as connection:
        subtype = connection.exec_driver_sql("SELECT subtype FROM pois GROUP BY subtype ORDER BY count(*) DESC LIMIT 1").scalar_one()
    body = client.post(f"{PREFIX}/spatial/market-gap", json={"target_subtypes": [subtype]}).json()
    assert body["weights"] == {"population": 0.4, "accessibility": 0.3, "competition": 0.3}
    scores = [row["score"] for row in body["rows"]]
    assert scores == sorted(scores, reverse=True) and body["rows"][0]["rank"] == 1
    assert len(body["rows"]) == 95 and body["method"]
    bad = client.post(f"{PREFIX}/spatial/market-gap", json={"target_subtypes": [subtype], "weights": {"population": 0.5, "accessibility": 0.5, "competition": 0.5}})
    assert bad.status_code == 422
    assert client.post(f"{PREFIX}/spatial/market-gap", json={"target_subtypes": []}).status_code == 422
