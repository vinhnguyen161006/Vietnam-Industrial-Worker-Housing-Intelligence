import pytest

PREFIX = "/api/v1"


@pytest.fixture
def imported(database_engine):
    with database_engine.connect() as connection:
        if connection.exec_driver_sql("SELECT count(*) FROM pois").scalar_one() == 0:
            pytest.skip("pois not imported")
    return database_engine


def get(client, path):
    response = client.get(f"{PREFIX}{path}")
    assert response.status_code == 200
    return response.json()


def test_every_point_and_road_belongs_to_a_commune(imported):
    with imported.connect() as connection:
        for table in ("pois", "roads", "companies"):
            assert connection.exec_driver_sql(f"SELECT count(*) FROM {table} WHERE commune_code IS NULL").scalar_one() == 0, table


def test_point_of_interest_totals_agree_across_pages(client, imported):
    overview = get(client, "/analytics/overview")["kpis"]["pois"]
    analytics = get(client, "/analytics/poi")
    assert analytics["total"] == overview
    assert sum(group["count"] for group in analytics["groups"]) == overview
    assert sum(row["total"] for row in analytics["matrix"]) == overview
    assert len(get(client, "/geojson/pois?province=75")["features"]) == overview
    assert get(client, "/pois?page_size=1")["total"] == overview


def test_company_and_population_totals_agree_across_pages(client, imported):
    overview = get(client, "/analytics/overview")["kpis"]
    business = get(client, "/analytics/business")
    assert business["total"] == overview["companies"]
    assert sum(row["total"] for row in business["matrix"]) == overview["companies"]
    assert len(get(client, "/geojson/companies?province=75")["features"]) == overview["companies"]
    population = get(client, "/analytics/population")
    communes = get(client, "/communes?province=75&page_size=500")["items"]
    assert population["total_population"] == overview["population"] == sum(item["population"] for item in communes)


def test_road_length_of_the_communes_adds_up_to_the_overview(client, imported):
    overview = get(client, "/analytics/overview")["kpis"]["road_km"]
    codes = [item["commune_code"] for item in get(client, "/communes?province=75&page_size=500")["items"]]
    total = sum(get(client, f"/communes/{code}/statistics")["road_km_total"] for code in codes)
    assert total == pytest.approx(overview, abs=1.0)
