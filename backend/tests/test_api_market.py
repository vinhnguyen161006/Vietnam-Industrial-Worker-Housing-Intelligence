import pytest

PREFIX = "/api/v1"
COMMUNE_SQL = (
    "SELECT c.commune_code FROM communes c WHERE c.province_code = '75' "
    "ORDER BY (SELECT count(*) FROM pois p WHERE p.commune_code = c.commune_code) DESC LIMIT 1"
)


@pytest.fixture
def commune_code(database_engine):
    with database_engine.connect() as connection:
        if connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one() == 0:
            pytest.skip("pois not imported")
        return connection.exec_driver_sql(COMMUNE_SQL).scalar_one()


def test_market_profile_counts_match_tables(client, database_engine, commune_code):
    response = client.get(f"{PREFIX}/communes/{commune_code}/market")
    assert response.status_code == 200
    body = response.json()
    with database_engine.connect() as connection:
        pois = dict(connection.exec_driver_sql("SELECT category, count(*) FROM pois WHERE commune_code = %s GROUP BY 1", (commune_code,)).all())
        companies = connection.exec_driver_sql("SELECT count(*) FROM companies WHERE commune_code = %s", (commune_code,)).scalar_one()
        roads = dict(
            connection.exec_driver_sql("SELECT road_class, round(sum(length_m) / 1000.0, 2)::float FROM roads WHERE commune_code = %s GROUP BY 1", (commune_code,)).all()
        )
    assert body["commune_code"] == commune_code
    assert body["poi_counts"] == pois
    assert body["companies"] == companies
    assert body["road_km"] == pytest.approx(roads)
    assert body["poi_total"] == sum(pois.values())
    assert body["area_km2"] > 0


def test_market_profile_outside_focus_is_404(client, database_engine):
    with database_engine.connect() as connection:
        other = connection.exec_driver_sql("SELECT commune_code FROM communes WHERE province_code <> '75' LIMIT 1").scalar_one()
    assert client.get(f"{PREFIX}/communes/{other}/market").status_code == 404
    assert client.get(f"{PREFIX}/communes/99999/market").status_code == 404


def test_market_summary_sums_communes(client, database_engine, commune_code):
    body = client.get(f"{PREFIX}/market/summary").json()
    with database_engine.connect() as connection:
        communes = connection.exec_driver_sql("SELECT count(*), sum(population) FROM communes WHERE province_code = '75'").one()
        pois = connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one()
        companies = connection.exec_driver_sql("SELECT count(*) FROM companies").scalar_one()
    assert body["communes"] == communes[0]
    assert body["population"] == communes[1]
    assert body["poi_total"] == pois
    assert body["companies"] == companies
    assert sum(body["poi_counts"].values()) == pois
    assert body["parks"] > 0 and body["road_km"]
