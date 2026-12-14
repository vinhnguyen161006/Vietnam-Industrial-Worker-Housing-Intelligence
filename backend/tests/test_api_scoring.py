import time

import pytest
from sqlalchemy import text

from app.services.commune_scoring import CRITERIA


def test_score_returns_ranked_items_with_disclaimer(client, database_engine):
    response = client.post("/api/v1/score", json={"top_n": 5})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 3000
    assert len(body["items"]) == 5
    assert [item["rank"] for item in body["items"]] == [1, 2, 3, 4, 5]
    scores = [item["score"] for item in body["items"]]
    assert scores == sorted(scores, reverse=True)
    assert "not an investment feasibility" in body["disclaimer"]
    assert sum(body["weights"].values()) == pytest.approx(1.0)
    assert {item["criterion"] for item in body["items"][0]["criteria"]} == set(CRITERIA)


def test_contributions_add_up_to_the_score(client, database_engine):
    body = client.post("/api/v1/score", json={"top_n": 3}).json()
    for item in body["items"]:
        assert sum(entry["contribution"] for entry in item["criteria"]) == pytest.approx(item["score"], abs=0.05)


def test_weights_are_normalised_and_change_the_ranking(client, database_engine):
    base = client.post("/api/v1/score", json={"top_n": 10}).json()
    access_only = client.post("/api/v1/score", json={"top_n": 10, "weights": {"access": 5}}).json()
    assert access_only["weights"]["access"] == pytest.approx(1.0)
    assert [i["commune_code"] for i in base["items"]] != [i["commune_code"] for i in access_only["items"]]


def test_province_filter(client, database_engine):
    body = client.post("/api/v1/score", json={"top_n": 5, "province": "31"}).json()
    assert body["total"] >= 3000
    assert body["items"] and all(item["province_code"] == "31" for item in body["items"])


@pytest.mark.parametrize("weights", [{"access": -1}, {"access": 0}, {}])
def test_bad_weights_are_rejected(client, database_engine, weights):
    assert client.post("/api/v1/score", json={"weights": weights}).status_code == 422


@pytest.mark.parametrize("scenario", [{"r": 1.5}, {"T": 0}, {"k": 0.5}, {"persons_per_unit": 0}])
def test_scenario_out_of_range_is_rejected(client, database_engine, scenario):
    assert client.post("/api/v1/score", json={"scenario": scenario}).status_code == 422


def test_scenario_changes_the_allocated_gap(client, database_engine):
    low = client.post("/api/v1/score", json={"top_n": 100, "scenario": {"r": 0.1}}).json()
    high = client.post("/api/v1/score", json={"top_n": 100, "scenario": {"r": 0.9}}).json()

    def gap_total(body):
        return sum(
            entry["raw"] or 0
            for item in body["items"]
            for entry in item["criteria"]
            if entry["criterion"] == "allocated_gap"
        )

    assert gap_total(high) > gap_total(low)


def test_breakdown_matches_score(client, database_engine):
    top = client.post("/api/v1/score", json={"top_n": 1}).json()["items"][0]
    breakdown = client.get(f"/api/v1/communes/{top['commune_code']}/breakdown")
    assert breakdown.status_code == 200
    assert breakdown.json()["score"] == pytest.approx(top["score"])
    assert breakdown.json()["rank"] == 1


def test_breakdown_unknown_commune_is_404(client, database_engine):
    assert client.get("/api/v1/communes/99999/breakdown").status_code == 404


def test_sensitivity_returns_two_points_per_criterion(client, database_engine):
    top = client.post("/api/v1/score", json={"top_n": 1}).json()["items"][0]
    response = client.post("/api/v1/sensitivity", json={"commune": top["commune_code"], "top_n": 10})
    assert response.status_code == 200
    body = response.json()
    assert body["baseline_rank"] == 1
    assert {row["criterion"] for row in body["rows"]} == set(CRITERIA)
    for row in body["rows"]:
        assert len(row["points"]) == 2
        assert {point["direction"] for point in row["points"]} == {"minus", "plus"}


def test_sensitivity_requires_a_commune(client, database_engine):
    assert client.post("/api/v1/sensitivity", json={}).status_code == 422
    assert client.post("/api/v1/sensitivity", json={"commune": "99999"}).status_code == 404


def test_score_covers_all_provinces(client, database_engine):
    with database_engine.connect() as connection:
        provinces = connection.execute(text("SELECT count(DISTINCT province_code) FROM communes")).scalar_one()
    seen = set()
    for code in client.get("/api/v1/provinces", params={"page_size": 100}).json()["items"]:
        body = client.post("/api/v1/score", json={"top_n": 1, "province": code["province_code"]}).json()
        seen.update(item["province_code"] for item in body["items"])
    assert len(seen) == provinces


def test_score_includes_communes_of_provinces_without_parks(client, database_engine):
    with database_engine.connect() as connection:
        province = connection.execute(
            text(
                "SELECT p.province_code FROM provinces p WHERE NOT EXISTS "
                "(SELECT 1 FROM industrial_parks i WHERE i.province_code = p.province_code) ORDER BY 1 LIMIT 1"
            )
        ).scalar()
    if province is None:
        pytest.skip("every province has industrial parks")
    body = client.post("/api/v1/score", json={"top_n": 3, "province": province}).json()
    assert body["items"]
    for item in body["items"]:
        criteria = {entry["criterion"]: entry for entry in item["criteria"]}
        assert criteria["allocated_gap"]["raw"] == 0
        assert criteria["access"]["raw"] == 0


def test_province_filter_keeps_national_rank(client, database_engine):
    national = client.post("/api/v1/score", json={"top_n": 400}).json()
    first = national["items"][0]
    scoped = client.post("/api/v1/score", json={"top_n": 400, "province": first["province_code"]}).json()
    assert scoped["items"][0]["commune_code"] == first["commune_code"]
    assert scoped["items"][0]["rank"] == 1
    national_ranks = {item["commune_code"]: item["rank"] for item in national["items"]}
    shared = [item for item in scoped["items"] if item["commune_code"] in national_ranks]
    assert shared and all(item["rank"] == national_ranks[item["commune_code"]] for item in shared)


def test_default_score_is_fast(client, database_engine):
    client.post("/api/v1/score", json={"top_n": 400})
    started = time.perf_counter()
    client.post("/api/v1/score", json={"top_n": 400, "weights": {"access": 3, "allocated_gap": 2}})
    assert time.perf_counter() - started < 2


def test_histogram_counts_every_scored_commune(client, database_engine):
    body = client.post("/api/v1/score", json={"top_n": 1}).json()
    assert len(body["histogram"]) == 20
    assert sum(body["histogram"]) == body["total"]


def test_province_scores_summarise_every_scored_commune(client, database_engine):
    national = client.post("/api/v1/score", json={"top_n": 100}).json()
    body = client.post("/api/v1/score/provinces", json={}).json()
    items = body["items"]
    assert sum(item["communes"] for item in items) == national["total"]
    assert sum(item["top_100"] for item in items) == 100
    first = national["items"][0]
    by_code = {item["province_code"]: item for item in items}
    assert by_code[first["province_code"]]["max_score"] == pytest.approx(first["score"])
    for item in items:
        assert sum(item["histogram"]) == item["communes"]
        assert set(item["criteria"]) == set(CRITERIA)
        assert 0 <= item["mean_score"] <= item["max_score"] <= 100
        assert all(value is None or 0 <= value <= 100 for value in item["criteria"].values())


def test_province_scores_follow_the_weights(client, database_engine):
    default = client.post("/api/v1/score/provinces", json={}).json()
    access = client.post("/api/v1/score/provinces", json={"weights": {"access": 1}}).json()
    assert access["weights"]["access"] == pytest.approx(1)
    assert [item["mean_score"] for item in access["items"]] != [item["mean_score"] for item in default["items"]]


def test_province_demand_summary_lists_every_province(client, database_engine):
    body = client.get("/api/v1/demand/provinces").json()
    assert len(body["items"]) == 34
    by_code = {item["province_code"]: item for item in body["items"]}
    assert by_code["24"]["status"] == "ok"
    assert by_code["24"]["workers_level"] == "B"
    assert all(item["total_gap"] >= 0 for item in body["items"])
