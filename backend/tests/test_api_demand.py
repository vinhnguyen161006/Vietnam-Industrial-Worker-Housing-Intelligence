import pytest

URL = "/api/v1/demand"
SCENARIO = {"r": 0.6, "T": 30, "persons_per_unit": 2.0, "m": 0.64}


def test_demand_follows_the_model_chain(client, database_engine):
    body = client.get(URL, params=SCENARIO).json()
    assert body["province_code"] == "75"
    assert body["status"] == "ok"
    assert body["workers_total"] > 0
    assert sum(park["workers"] for park in body["parks"]) == pytest.approx(body["workers_total"])
    assert body["total_demand"] == pytest.approx(body["workers_total"] * 0.64 * 0.6)
    for park in body["parks"]:
        assert park["gap"] == pytest.approx(max(0, park["demand"] - park["supply"]))
    assert body["total_allocated"] <= body["total_gap"] + 1e-6


def test_changing_r_changes_demand_as_formula_says(client):
    low = client.get(URL, params={**SCENARIO, "r": 0.3}).json()
    high = client.get(URL, params={**SCENARIO, "r": 0.6}).json()
    assert high["total_demand"] == pytest.approx(2 * low["total_demand"])


def test_worker_override_is_a_level_d_input(client):
    body = client.get(URL, params={**SCENARIO, "workers": 100000}).json()
    assert body["workers_total"] == 100000
    assert body["workers_level"] == "D"


def test_assumptions_are_labelled_by_level(client):
    body = client.get(URL, params={"r": 0.6, "T": 30, "persons_per_unit": 2.0}).json()
    levels = {item["name"]: item["level"] for item in body["assumptions"]}
    assert levels["rent_share"] == "D"
    assert levels["threshold_km"] == "D"
    assert levels["persons_per_unit"] == "D"
    assert levels["out_of_province_share"] == "D"
    assert "default assumption" in body["share_origin"]


def test_explicit_share_is_a_user_input(client):
    body = client.get(URL, params=SCENARIO).json()
    assert body["share_origin"] == "user input"


@pytest.mark.parametrize(
    "override",
    [{"r": 1.5}, {"r": -0.1}, {"T": 0}, {"T": 500}, {"k": 0.5}, {"k": 4}, {"persons_per_unit": 0}, {"m": 2}, {"workers": 0}],
)
def test_out_of_range_parameters_are_rejected(client, override):
    assert client.get(URL, params={**SCENARIO, **override}).status_code == 422
