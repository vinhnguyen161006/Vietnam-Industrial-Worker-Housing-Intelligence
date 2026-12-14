import pytest
from sqlalchemy import text

from app.etl.import_data import build_commune_access

TEST_SOURCE = "TEST FIXTURE demand"
EMPTY_PROVINCES_SQL = text(
    "SELECT p.province_code FROM provinces p "
    "WHERE NOT EXISTS (SELECT 1 FROM industrial_parks i WHERE i.province_code = p.province_code) "
    "AND NOT EXISTS (SELECT 1 FROM province_workers w WHERE w.province_code = p.province_code) "
    "AND NOT EXISTS (SELECT 1 FROM housing_projects h WHERE h.province_code = p.province_code) "
    "AND EXISTS (SELECT 1 FROM communes c WHERE c.province_code = p.province_code) ORDER BY 1"
)


def base(province: str) -> dict:
    return {"province": province, "workers": 40000, "m": 0.64, "r": 0.6, "T": 0.1, "k": 1.0, "persons_per_unit": 2.0}


@pytest.fixture(scope="module")
def empty_provinces(database_engine) -> list[str]:
    with database_engine.connect() as connection:
        codes = list(connection.execute(EMPTY_PROVINCES_SQL).scalars())
    if not codes:
        pytest.skip("every province has industrial parks or a worker total")
    return codes


@pytest.fixture(scope="module")
def province(empty_provinces) -> str:
    return empty_provinces[0]


@pytest.fixture(scope="module", autouse=True)
def fixture_rows(database_engine, province):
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
            {"p": province},
        ).one()
        connection.execute(
            text(
                "INSERT INTO industrial_parks (park_code, province_code, name, status, area_ha, occupancy, location, source_id, confidence_level) "
                "VALUES ('TEST-D1', :p, 'Demand Park', 'operating', 100, 1, :point, :s, 'B'), "
                "('TEST-D2', :p, 'Remote Park', 'operating', 100, 1, ST_Translate(:point, 0.5, 0.5), :s, 'B')"
            ),
            {"p": province, "point": commune.point, "s": source_id},
        )
        connection.execute(
            text(
                "INSERT INTO housing_projects (project_code, province_code, name, units, status, location, source_id, confidence_level) "
                "VALUES ('TEST-DH1', :p, 'Demand Housing', 2500, 'operating', :point, :s, 'B')"
            ),
            {"p": province, "point": commune.point, "s": source_id},
        )
        build_commune_access(connection)
    yield commune.commune_code
    with database_engine.begin() as connection:
        connection.execute(text("DELETE FROM housing_projects WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM industrial_parks WHERE source_id = :s"), {"s": source_id})
        connection.execute(text("DELETE FROM data_sources WHERE id = :s"), {"s": source_id})


def test_reference_case_through_the_api(client, fixture_rows, province):
    body = client.get("/api/v1/demand", params=base(province)).json()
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


def test_changing_r_changes_demand_as_formula_says(client, province):
    low = client.get("/api/v1/demand", params={**base(province), "r": 0.3}).json()
    high = client.get("/api/v1/demand", params={**base(province), "r": 0.6}).json()
    assert high["total_demand"] == pytest.approx(2 * low["total_demand"])


def test_assumptions_are_labelled_level_d(client, province):
    body = client.get("/api/v1/demand", params=base(province)).json()
    levels = {item["name"]: item["level"] for item in body["assumptions"]}
    assert levels["rent_share"] == "D"
    assert levels["threshold_km"] == "D"
    assert levels["tortuosity"] == "D"
    assert levels["persons_per_unit"] == "D"
    assert levels["out_of_province_share"] == "D"
    assert body["share_origin"] == "user input"


def test_missing_worker_total_reports_no_verified_data(client, province):
    params = {key: value for key, value in base(province).items() if key != "workers"}
    body = client.get("/api/v1/demand", params=params).json()
    assert body["status"] == "no verified data"
    assert body["parks"] == []
    assert "worker total" in body["message"]


def test_province_without_parks_reports_no_parks(client, empty_provinces):
    if len(empty_provinces) < 2:
        pytest.skip("no second province without parks")
    body = client.get("/api/v1/demand", params={"province": empty_provinces[1]}).json()
    assert body["status"] == "no parks"
    assert "no industrial parks" in body["message"]


@pytest.mark.parametrize(
    "override",
    [{"r": 1.5}, {"r": -0.1}, {"T": 0}, {"T": 500}, {"k": 0.5}, {"k": 4}, {"persons_per_unit": 0}, {"m": 2}, {"workers": 0}],
)
def test_out_of_range_parameters_are_rejected(client, override):
    assert client.get("/api/v1/demand", params={**base("01"), **override}).status_code == 422


def test_province_is_required_and_validated(client):
    assert client.get("/api/v1/demand").status_code == 422
    assert client.get("/api/v1/demand", params={"province": "abc"}).status_code == 422
    assert client.get("/api/v1/demand", params={"province": "99"}).status_code == 404


def test_commune_access_matches_live_distance(database_engine):
    with database_engine.connect() as connection:
        rows = connection.execute(
            text(
                "SELECT a.metres, ST_Distance(ST_PointOnSurface(c.geometry)::geography, p.location::geography) AS live "
                "FROM commune_access a JOIN communes c USING (commune_code) JOIN industrial_parks p USING (park_code) "
                "ORDER BY a.commune_code, a.park_code LIMIT 5"
            )
        ).all()
    assert rows
    assert all(abs(float(row.metres) - row.live) < 1 for row in rows)
