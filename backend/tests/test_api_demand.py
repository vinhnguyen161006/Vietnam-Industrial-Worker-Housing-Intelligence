import pytest
from sqlalchemy import text

TEST_SOURCE = "TEST FIXTURE demand"
PROVINCE = "01"
BASE = {"province": PROVINCE, "workers": 40000, "m": 0.64, "r": 0.6, "T": 0.1, "k": 1.0, "persons_per_unit": 2.0}


@pytest.fixture(scope="module", autouse=True)
def fixture_rows(database_engine):
    with database_engine.begin() as connection:
        source_id = connection.execute(
            text(
                "INSERT INTO data_sources (source_name, publisher, source_url, data_description, statistical_year, "
                "administrative_version, collection_date, license, file_format, data_status, confidence_level) "
                "VALUES (:name, 'test', 'https://example.test', 'fixture', 2025, '2025-07-01', CURRENT_DATE, NULL, 'CSV', 'derived', 'B') "
                "RETURNING id"
            ),
            {"name": TEST_SOURCE},
        ).scalar_one()
        commune = connection.execute(
            text(
                "SELECT commune_code, ST_PointOnSurface(geometry) AS point FROM communes "
                "WHERE province_code = :p ORDER BY commune_code LIMIT 1"
            ),
            {"p": PROVINCE},
        ).one()
        connection.execute(
            text(
                "INSERT INTO industrial_parks (park_code, province_code, name, status, area_ha, occupancy, location, source_id, confidence_level) "
                "VALUES ('TEST-D1', :p, 'Demand Park', 'operating', 100, 1, :point, :s, 'B'), "
                "('TEST-D2', :p, 'Remote Park', 'operating', 100, 1, ST_Translate(:point, 0.5, 0.5), :s, 'B')"
            ),
            {"p": PROVINCE, "point": commune.point, "s": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO housing_projects (project_code, province_code, name, units, status, location, source_id, confidence_level) "
                "VALUES ('TEST-DH1', :p, 'Demand Housing', 2500, 'operating', :point, :s, 'B')"
            ),
            {"p": PROVINCE, "point": commune.point, "s": source_id},
        )
    yield commune.commune_code
    with database_engine.begin() as connection:
        connection.execute(text("DELETE FROM housing_projects WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM industrial_parks WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM data_sources WHERE id = :s"), {"s": source_id})


def test_reference_case_through_the_api(client, fixture_rows):
    body = client.get("/api/v1/demand", params=BASE).json()
    assert body["status"] == "ok"
    near = next(park for park in body["parks"] if park["park_code"] == "TEST-D1")
    far = next(park for park in body["parks"] if park["park_code"] == "TEST-D2")
    assert near["workers"] == pytest.approx(20000)
    assert near["demand"] == pytest.approx(7680)
    assert near["supply"] == pytest.approx(5000)
    assert near["gap"] == pytest.approx(2680)
    assert near["allocated"] == pytest.approx(2680)
    top = body["communes"][0]
    assert top["commune_code"] == fixture_rows
    assert top["allocated_gap"] == pytest.approx(2680)
    assert far["unallocated"] is True
    assert body["unallocated_parks"] == ["TEST-D2"]
    assert body["total_allocated"] <= body["total_gap"] + 1e-6


def test_changing_r_changes_demand_as_formula_says(client):
    low = client.get("/api/v1/demand", params={**BASE, "r": 0.3}).json()
    high = client.get("/api/v1/demand", params={**BASE, "r": 0.6}).json()
    assert high["total_demand"] == pytest.approx(2 * low["total_demand"])


def test_assumptions_are_labelled_level_d(client):
    body = client.get("/api/v1/demand", params=BASE).json()
    levels = {item["name"]: item["level"] for item in body["assumptions"]}
    assert levels["rent_share"] == "D"
    assert levels["threshold_km"] == "D"
    assert levels["tortuosity"] == "D"
    assert levels["persons_per_unit"] == "D"
    assert levels["out_of_province_share"] == "D"
    assert body["share_origin"] == "user input"


def test_missing_worker_total_reports_no_verified_data(client):
    params = {key: value for key, value in BASE.items() if key != "workers"}
    body = client.get("/api/v1/demand", params=params).json()
    assert body["status"] == "no verified data"
    assert body["parks"] == []
    assert "worker total" in body["message"]


def test_province_without_parks_reports_no_verified_data(client):
    body = client.get("/api/v1/demand", params={"province": "79"}).json()
    assert body["status"] == "no verified data"
    assert "no industrial parks" in body["message"]


@pytest.mark.parametrize(
    "override",
    [{"r": 1.5}, {"r": -0.1}, {"T": 0}, {"T": 500}, {"k": 0.5}, {"k": 4}, {"persons_per_unit": 0}, {"m": 2}, {"workers": 0}],
)
def test_out_of_range_parameters_are_rejected(client, override):
    assert client.get("/api/v1/demand", params={**BASE, **override}).status_code == 422


def test_province_is_required_and_validated(client):
    assert client.get("/api/v1/demand").status_code == 422
    assert client.get("/api/v1/demand", params={"province": "abc"}).status_code == 422
    assert client.get("/api/v1/demand", params={"province": "99"}).status_code == 404
