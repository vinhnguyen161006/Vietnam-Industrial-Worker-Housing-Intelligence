import time

import pytest
from app.services.commune_scoring import CRITERIA


def test_score_returns_ranked_items_with_disclaimer(client, database_engine):
    response = client.post("/api/v1/score", json={"top_n": 5})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 95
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


def test_default_score_is_fast(client, database_engine):
    client.post("/api/v1/score", json={"top_n": 400})
    started = time.perf_counter()
    client.post("/api/v1/score", json={"top_n": 400, "weights": {"access": 3, "allocated_gap": 2}})
    assert time.perf_counter() - started < 2


def test_histogram_counts_every_scored_commune(client, database_engine):
    body = client.post("/api/v1/score", json={"top_n": 1}).json()
    assert len(body["histogram"]) == 20
    assert sum(body["histogram"]) == body["total"]


def test_every_scored_commune_belongs_to_the_focus_province(client, database_engine):
    body = client.post("/api/v1/score", json={"top_n": 400}).json()
    assert {item["province_code"] for item in body["items"]} == {"75"}
    assert len(body["items"]) == body["total"] == 95
