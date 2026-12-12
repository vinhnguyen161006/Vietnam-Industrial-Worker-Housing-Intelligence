import pytest

from app.services.scoring import min_max

BASE = "/api/v1/decision-support"


def _scores_from_db(db_rows):
    populations = [row["population"] for row in db_rows]
    densities = [row["population_density"] for row in db_rows]
    pop_scores = dict(zip((row["province_code"] for row in db_rows), min_max(populations)))
    density_scores = dict(zip((row["province_code"] for row in db_rows), min_max(densities)))
    return pop_scores, density_scores


def test_rankings_default_lists_all_provinces_sorted(client, database_engine):
    response = client.get(BASE + "/rankings")
    assert response.status_code == 200
    body = response.json()
    assert body["province_count"] == 34
    assert len(body["items"]) == 34
    scores = [item["score"] for item in body["items"]]
    assert scores == sorted(scores, reverse=True)
    assert all(0 <= score <= 100 for score in scores)
    assert body["weights"] == {"population_weight": 0.5, "density_weight": 0.5}


def test_rankings_scores_match_hand_calculation_from_db(client, db_rows):
    body = client.get(BASE + "/rankings").json()
    pop_scores, density_scores = _scores_from_db(db_rows)
    for item in body["items"]:
        code = item["province_code"]
        expected = 0.5 * pop_scores[code] + 0.5 * density_scores[code]
        assert item["score"] == pytest.approx(expected, abs=1e-6)
        assert item["indicators"]["population"]["score"] == pytest.approx(pop_scores[code], abs=1e-6)
        assert item["indicators"]["population_density"]["score"] == pytest.approx(density_scores[code], abs=1e-6)


def test_rankings_contribution_is_weight_times_score(client):
    body = client.get(BASE + "/rankings", params={"population_weight": 0.8, "density_weight": 0.2}).json()
    for item in body["items"][:5]:
        pop = item["indicators"]["population"]
        assert pop["contribution"] == pytest.approx(0.8 * pop["score"], abs=1e-6)


def test_rankings_extremes_hanoi_and_lai_chau(client, db_rows):
    body = client.get(BASE + "/rankings").json()
    by_code = {item["province_code"]: item for item in body["items"]}
    most_populous = max(db_rows, key=lambda row: row["population"])["province_code"]
    least_dense = min(db_rows, key=lambda row: row["population_density"])["province_code"]
    assert by_code[most_populous]["indicators"]["population"]["score"] == pytest.approx(100)
    assert by_code[least_dense]["indicators"]["population_density"]["score"] == pytest.approx(0)


def test_rankings_population_only_weights_match_population_order(client, db_rows):
    body = client.get(BASE + "/rankings", params={"population_weight": 1, "density_weight": 0}).json()
    expected = [row["province_code"] for row in sorted(db_rows, key=lambda row: -row["population"])]
    assert [item["province_code"] for item in body["items"]] == expected
    assert body["items"][0]["rank"] == 1


def test_rankings_indicator_bounds_are_national(client, db_rows):
    body = client.get(BASE + "/rankings").json()
    indicators = {item["key"]: item for item in body["indicators"]}
    assert indicators["population"]["min"] == min(row["population"] for row in db_rows)
    assert indicators["population"]["max"] == max(row["population"] for row in db_rows)
    assert indicators["population_density"]["min"] == pytest.approx(min(row["population_density"] for row in db_rows))


@pytest.mark.parametrize(
    "params",
    [
        {"population_weight": 0.9, "density_weight": 0.0},
        {"population_weight": 1.5, "density_weight": -0.5},
        {"population_weight": "abc"},
    ],
)
def test_rankings_invalid_weights_return_422(client, params):
    response = client.get(BASE + "/rankings", params=params)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_rankings_unknown_year_returns_404(client):
    response = client.get(BASE + "/rankings", params={"year": 1999})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_compare_keeps_request_order_and_national_scores(client):
    ranking = {item["province_code"]: item for item in client.get(BASE + "/rankings").json()["items"]}
    response = client.post(BASE + "/compare", json={"province_codes": ["79", "01"]})
    assert response.status_code == 200
    items = response.json()["items"]
    assert [item["province_code"] for item in items] == ["79", "01"]
    for item in items:
        assert item["score"] == pytest.approx(ranking[item["province_code"]]["score"], abs=1e-9)
        assert item["rank"] == ranking[item["province_code"]]["rank"]


def test_compare_with_custom_weights(client):
    response = client.post(
        BASE + "/compare",
        json={"province_codes": ["79", "01"], "weights": {"population_weight": 1, "density_weight": 0}},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["weights"] == {"population_weight": 1.0, "density_weight": 0.0}
    assert body["items"][0]["score"] == pytest.approx(body["items"][0]["indicators"]["population"]["score"])


@pytest.mark.parametrize(
    "codes",
    [
        ["79"],
        ["79", "79"],
        ["79", "99"],
        ["79", "1"],
        ["01", "02", "03", "04", "05", "06"],
    ],
)
def test_compare_invalid_codes_return_422(client, codes):
    response = client.post(BASE + "/compare", json={"province_codes": codes})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_compare_unknown_but_well_formed_code_returns_422_with_details(client):
    response = client.post(BASE + "/compare", json={"province_codes": ["79", "99"]})
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert "99" in error["message"]
    assert error["details"][0]["location"] == ["body", "province_codes"]


def test_compare_invalid_weights_return_422(client):
    response = client.post(
        BASE + "/compare",
        json={"province_codes": ["79", "01"], "weights": {"population_weight": 0.9, "density_weight": 0.0}},
    )
    assert response.status_code == 422


def test_compare_unknown_year_returns_404(client):
    response = client.post(BASE + "/compare", json={"province_codes": ["79", "01"], "year": 1999})
    assert response.status_code == 404
