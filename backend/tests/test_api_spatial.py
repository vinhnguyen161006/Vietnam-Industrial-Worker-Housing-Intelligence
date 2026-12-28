import pytest
from shapely.geometry import shape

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
    assert body["center_commune"] in {item["commune_code"] for item in body["communes"]}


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


def market_gap(client, **payload):
    return client.post(f"{PREFIX}/spatial/market-gap", json=payload)


def test_target_groups_have_points(client, park_code):
    groups = client.get(f"{PREFIX}/spatial/target-groups").json()
    assert len(groups) == 12 and all(item["count"] > 0 and item["label"] for item in groups)


def test_market_gap_ranking_and_weights(client, park_code):
    body = market_gap(client, target_groups=["grocery"]).json()
    assert body["weights"] == {"population": 0.4, "accessibility": 0.3, "competition": 0.3}
    scores = [row["score"] for row in body["rows"]]
    assert scores == sorted(scores, reverse=True)
    assert [row["rank"] for row in body["rows"]] == list(range(1, len(scores) + 1))
    assert body["method"]
    assert market_gap(client, target_groups=["grocery"], weights={"population": 0.5, "accessibility": 0.5, "competition": 0.5}).status_code == 422
    assert market_gap(client, target_groups=[]).status_code == 422
    assert market_gap(client, target_groups=["tạp hóa"]).status_code == 422


def test_market_gap_sets_aside_communes_without_enough_data(client, park_code):
    body = market_gap(client, target_groups=["grocery"]).json()
    ranked = {row["commune_code"] for row in body["rows"]}
    aside = {item["commune_code"] for item in body["insufficient"]}
    assert len(body["rows"]) + len(body["insufficient"]) == 95 == len(ranked | aside)
    assert aside and all(item["reason"] == "no_population" or item["poi_total"] < 100 for item in body["insufficient"])


def test_market_gap_stability_brackets_the_rank(client, park_code):
    for row in market_gap(client, target_groups=["cafe"]).json()["rows"]:
        assert 1 <= row["best_rank"] <= row["rank"] <= row["worst_rank"]
        assert 0 <= row["top5_count"] <= row["scenarios"] == 7


def test_market_gap_validation_shares(client, park_code):
    response = client.get(f"{PREFIX}/spatial/market-gap/validation")
    assert response.status_code == 200
    chains = {item["code"]: item for item in response.json()["chains"]}
    assert set(chains) == {"bhx", "dmx", "tgdd", "pharmacy_chains"}
    for item in chains.values():
        assert item["stores"] >= item["communes"] > 0
        for name in ("model", "density", "population", "random"):
            assert 0 <= item["top10"][name] <= item["top20"][name] <= 1
    assert 120 < chains["bhx"]["stores"] < 271


def isochrone(client, center, mode):
    return client.post(f"{PREFIX}/spatial/isochrone", json={"center": center, "mode": mode})


def test_isochrone_bands_are_nested(client, database_engine):
    with database_engine.connect() as connection:
        if not connection.exec_driver_sql("SELECT count(*) FROM road_edges").scalar_one():
            pytest.skip("road graph not loaded")
    for mode in ("walk", "motorbike"):
        body = isochrone(client, {"point": {"lat": 10.95, "lng": 106.85}}, mode).json()
        assert [band["minutes"] for band in body["bands"]] == [5, 10, 15]
        shapes = [shape(band["polygon"]) for band in body["bands"]]
        assert all(item.is_valid for item in shapes)
        for inner, outer, small, large in zip(shapes, shapes[1:], body["bands"], body["bands"][1:]):
            assert inner.difference(outer).area < inner.area * 1e-4
            for key in ("area_km2", "estimated_population", "poi_total", "company_total"):
                assert small[key] <= large[key]


def test_a_site_in_the_middle_of_a_long_road_reaches_along_it(client, database_engine):
    with database_engine.connect() as connection:
        road = connection.exec_driver_sql(
            "SELECT ST_Y(ST_LineInterpolatePoint(geometry, 0.5)), ST_X(ST_LineInterpolatePoint(geometry, 0.5)) FROM road_edges "
            "WHERE walk AND length_m BETWEEN 2500 AND 4000 AND ST_Within(geometry, (SELECT geometry FROM provinces WHERE province_code = '75')) AND abs(length_m - ST_Length(geometry::geography)) < 30 ORDER BY length_m DESC LIMIT 1"
        ).one_or_none()
    if road is None:
        pytest.skip("road graph not loaded")
    area = isochrone(client, {"point": {"lat": road[0], "lng": road[1]}}, "walk").json()["bands"][0]["area_km2"]
    assert 0.12 < area < 0.6


def test_isochrone_rejects_bad_centres(client, park_code):
    assert isochrone(client, {"point": {"lat": 21.0, "lng": 105.8}}, "walk").status_code == 422
    assert isochrone(client, {"park_code": "NOPE"}, "walk").status_code == 404
    assert isochrone(client, {"park_code": park_code}, "car").status_code == 422
    remote = isochrone(client, {"point": {"lat": 11.45, "lng": 107.35}}, "walk")
    assert remote.status_code == 200 and remote.json()["bands"][0]["area_km2"] > 0


def test_buffer_names_the_nearest_road(client, park_code):
    assert buffer(client, {"point": {"lat": 10.95, "lng": 106.85}}, 1).json()["near_road"]


def test_the_customer_group_replaces_the_population_input(client, park_code):
    resident = market_gap(client, target_groups=["cafe"]).json()
    student = market_gap(client, target_groups=["cafe"], customer="student").json()
    assert resident["customer"] == "resident" and student["customer"] == "student"
    assert all(row["customer_value"] == pytest.approx(row["population_density"]) for row in resident["rows"])
    assert max(student["rows"], key=lambda row: row["customer_value"])["population_score"] == 100
    assert [row["commune_code"] for row in resident["rows"]] != [row["commune_code"] for row in student["rows"]]
    assert market_gap(client, target_groups=["cafe"], customer="robot").status_code == 422


def test_validation_reports_the_model_without_competition(client, park_code):
    chains = client.get(f"{PREFIX}/spatial/market-gap/validation").json()["chains"]
    assert all(0 <= chain["top20"]["no_competition"] <= 1 for chain in chains if chain["stores"])


def test_commune_statistics_carry_the_province_median(client, park_code):
    medians = client.get(f"{PREFIX}/communes/26041/statistics").json()["medians"]
    assert set(medians) == {"population", "density", "pois_per_km2", "companies_per_km2", "road_km_per_km2"}
    assert all(value >= 0 for value in medians.values())
