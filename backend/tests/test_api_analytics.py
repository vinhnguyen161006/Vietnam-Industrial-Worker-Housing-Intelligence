import pytest

PREFIX = "/api/v1"


@pytest.fixture
def imported(database_engine):
    with database_engine.connect() as connection:
        if connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one() == 0:
            pytest.skip("pois not imported")
    return database_engine


@pytest.fixture
def busy_commune(imported):
    with imported.connect() as connection:
        return connection.exec_driver_sql(
            "SELECT c.commune_code FROM communes c WHERE c.province_code = '75' "
            "ORDER BY (SELECT count(*) FROM pois p WHERE p.commune_code = c.commune_code) DESC LIMIT 1"
        ).scalar_one()


def test_commune_statistics_match_tables(client, imported, busy_commune):
    response = client.get(f"{PREFIX}/communes/{busy_commune}/statistics")
    assert response.status_code == 200
    body = response.json()
    with imported.connect() as connection:
        pois = dict(connection.exec_driver_sql("SELECT category, count(*) FROM pois WHERE commune_code = %s GROUP BY 1", (busy_commune,)).all())
        companies = connection.exec_driver_sql("SELECT count(*) FROM companies WHERE commune_code = %s", (busy_commune,)).scalar_one()
        roads = dict(
            connection.exec_driver_sql("SELECT road_class, round(sum(length_m) / 1000.0, 2)::float FROM roads WHERE commune_code = %s GROUP BY 1", (busy_commune,)).all()
        )
    assert body["poi_counts"] == pois
    assert body["poi_total"] == sum(pois.values())
    assert body["company_total"] == companies
    assert body["road_km"] == pytest.approx(roads)
    assert body["area_km2"] > 0


def test_commune_statistics_unknown_is_404(client):
    assert client.get(f"{PREFIX}/communes/99999/statistics").status_code == 404


def test_removed_market_endpoints(client):
    assert client.get(f"{PREFIX}/market/summary").status_code == 404
    assert client.get(f"{PREFIX}/communes/00001/market").status_code == 404


def test_overview_totals_match_tables(client, imported):
    body = client.get(f"{PREFIX}/analytics/overview").json()
    with imported.connect() as connection:
        communes = connection.exec_driver_sql("SELECT count(*), sum(population) FROM communes WHERE province_code = '75'").one()
        pois = connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one()
        companies = connection.exec_driver_sql("SELECT count(*) FROM companies").scalar_one()
    assert body["kpis"]["communes"] == communes[0]
    assert body["kpis"]["population"] == communes[1]
    assert body["kpis"]["pois"] == pois
    assert body["kpis"]["companies"] == companies
    assert sum(item["count"] for item in body["poi_groups"]) == pois
    assert sum(item["count"] for item in body["industries"]) == companies
    assert len(body["top_population"]) == 10
    assert body["top_population"][0]["value"] >= body["top_population"][-1]["value"]
    assert body["insights"]


def test_population_filters(client, imported):
    full = client.get(f"{PREFIX}/analytics/population").json()
    wards = client.get(f"{PREFIX}/analytics/population", params={"unit_type": "ward"}).json()
    assert full["units"] == len(full["rows"]) == 95
    assert 0 < wards["units"] < full["units"]
    assert all(row["unit_type"] == "ward" for row in wards["rows"])
    assert sum(row["population"] or 0 for row in full["rows"]) == full["total_population"]
    ranked = [row for row in full["rows"] if row["population_rank"] == 1]
    assert ranked and ranked[0]["population"] == max(row["population"] or 0 for row in full["rows"])
    dense = client.get(f"{PREFIX}/analytics/population", params={"min_density": 1000}).json()
    assert all(row["density"] >= 1000 for row in dense["rows"])


def test_population_unknown_year_is_404(client, imported):
    assert client.get(f"{PREFIX}/analytics/population", params={"year": 1999}).status_code == 404


def test_poi_analytics_group_filter(client, imported):
    everything = client.get(f"{PREFIX}/analytics/poi").json()
    education = client.get(f"{PREFIX}/analytics/poi", params={"group": "education"}).json()
    assert everything["total"] == sum(item["count"] for item in everything["groups"])
    assert education["total"] == next(item["count"] for item in everything["groups"] if item["code"] == "education")
    assert [item["code"] for item in education["groups"]] == ["education"]


def test_poi_analytics_unknown_commune_is_404(client, imported):
    assert client.get(f"{PREFIX}/analytics/poi", params={"commune": "00000"}).status_code == 404


def test_business_analytics_industry_filter(client, imported):
    everything = client.get(f"{PREFIX}/analytics/business").json()
    manufacturing = client.get(f"{PREFIX}/analytics/business", params={"industry": "manufacturing"}).json()
    assert everything["total"] == sum(item["count"] for item in everything["industries"])
    assert manufacturing["total"] == next(item["count"] for item in everything["industries"] if item["code"] == "manufacturing")
    assert manufacturing["communes_covered"] <= everything["communes_covered"]
    assert len(everything["top_by_count"]) <= 10


def test_business_rejects_unknown_industry(client):
    assert client.get(f"{PREFIX}/analytics/business", params={"industry": "mining"}).status_code == 422


def test_compare_two_to_five(client, imported):
    codes = [row["commune_code"] for row in client.get(f"{PREFIX}/analytics/population").json()["rows"]][:5]
    for size in (2, 3, 4, 5):
        body = client.post(f"{PREFIX}/analytics/compare", json={"communes": codes[:size]}).json()
        assert [item["commune_code"] for item in body["communes"]] == codes[:size]
    assert client.post(f"{PREFIX}/analytics/compare", json={"communes": codes[:1]}).status_code == 422
    assert client.post(f"{PREFIX}/analytics/compare", json={"communes": codes + ["00000"]}).status_code == 422


def test_compare_rejects_duplicates_and_unknown(client, imported):
    code = client.get(f"{PREFIX}/analytics/population").json()["rows"][0]["commune_code"]
    assert client.post(f"{PREFIX}/analytics/compare", json={"communes": [code, code]}).status_code == 422
    assert client.post(f"{PREFIX}/analytics/compare", json={"communes": [code, "00000"]}).status_code == 404
