import pytest

PREFIX = "/api/v1"
IDS = ("boundaries", "roads", "pois", "population", "companies", "parks", "housing")


@pytest.fixture
def imported(database_engine):
    with database_engine.connect() as connection:
        if connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one() == 0:
            pytest.skip("pois not imported")
    return database_engine


def test_datasets_list(client, imported):
    body = client.get(f"{PREFIX}/datasets").json()
    assert [item["id"] for item in body] == list(IDS)
    for item in body:
        assert item["records"] > 0 and item["sources"] and item["status"] == "ready"
        assert 0 <= item["coverage"] <= 1


def test_quality_metrics_are_ratios(client, imported):
    for dataset_id in IDS:
        body = client.get(f"{PREFIX}/datasets/{dataset_id}/quality").json()
        assert [metric["key"] for metric in body["metrics"]] == [
            "completeness",
            "coordinate_validity",
            "geographic_coverage",
            "duplicate_rate",
            "verification_rate",
        ]
        for metric in body["metrics"]:
            assert metric["value"] is None or 0 <= metric["value"] <= 1


def test_quality_pois_matches_sql(client, imported):
    body = client.get(f"{PREFIX}/datasets/pois/quality").json()
    coverage = next(metric for metric in body["metrics"] if metric["key"] == "geographic_coverage")
    with imported.connect() as connection:
        inside = connection.exec_driver_sql(
            "SELECT count(*) FROM pois WHERE ST_Within(geometry, (SELECT geometry FROM provinces WHERE province_code = '75'))"
        ).scalar_one()
    assert coverage["numerator"] == inside


def test_history_and_unknown_dataset(client, imported):
    assert isinstance(client.get(f"{PREFIX}/datasets/roads/history").json(), list)
    assert client.get(f"{PREFIX}/datasets/schools/quality").status_code == 422
