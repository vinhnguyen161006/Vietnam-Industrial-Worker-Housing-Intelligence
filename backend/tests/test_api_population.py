import statistics as statistics_lib

import pytest
from sqlalchemy import text

LATEST_ROWS_SQL = text(
    """
    SELECT p.province_code, p.unit_type, s.population, s.area_km2, s.population_density
    FROM population_statistics s
    JOIN provinces p ON p.province_code = s.province_code
    WHERE s.statistical_year = (SELECT max(statistical_year) FROM population_statistics)
    """
)


@pytest.fixture
def db_rows(database_engine):
    with database_engine.connect() as connection:
        rows = connection.execute(LATEST_ROWS_SQL).mappings().all()
    return [
        {
            "province_code": row["province_code"],
            "unit_type": row["unit_type"],
            "population": int(row["population"]),
            "area_km2": float(row["area_km2"]),
            "population_density": float(row["population_density"]),
        }
        for row in rows
    ]


def _rank_of(rows, key, code):
    value = next(row[key] for row in rows if row["province_code"] == code)
    return 1 + sum(1 for row in rows if row[key] > value)


def test_population_list_defaults_to_all_provinces_with_meta(client, database_engine):
    response = client.get("/api/v1/population", params={"page_size": 100})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 34
    assert len(body["items"]) == 34
    assert body["meta"]["statistical_year"] == 2025
    assert body["meta"]["units"]["population"] == "persons"
    assert body["meta"]["has_mock_data"] is False
    assert body["meta"]["sources"]
    assert all(item["population_rank"] is not None for item in body["items"])


def test_population_sorted_by_population_desc_starts_with_largest(client, db_rows):
    response = client.get(
        "/api/v1/population",
        params={"sort_by": "population", "order": "desc", "page_size": 1},
    )
    assert response.status_code == 200
    largest = max(db_rows, key=lambda row: row["population"])
    assert response.json()["items"][0]["province_code"] == largest["province_code"]


def test_population_search_ignores_accents(client, database_engine):
    response = client.get("/api/v1/population", params={"q": "ha noi"})
    assert response.status_code == 200
    assert [item["province_code"] for item in response.json()["items"]] == ["01"]


def test_population_city_filter_matches_database(client, db_rows):
    response = client.get("/api/v1/population", params={"unit_type": "city", "page_size": 100})
    expected = [row for row in db_rows if row["unit_type"] == "city"]
    assert response.json()["total"] == len(expected) == 6


def test_population_page_beyond_range_is_empty_with_total(client, database_engine):
    response = client.get("/api/v1/population", params={"page": 100, "page_size": 50})
    body = response.json()
    assert response.status_code == 200
    assert body["items"] == []
    assert body["total"] == 34


def test_population_rank_is_stable_under_filter(client, database_engine):
    unfiltered = client.get("/api/v1/population", params={"page_size": 100}).json()["items"]
    filtered = client.get("/api/v1/population", params={"q": "ha noi"}).json()["items"]
    rank_unfiltered = next(item for item in unfiltered if item["province_code"] == "01")["population_rank"]
    assert filtered[0]["population_rank"] == rank_unfiltered


def test_population_rank_matches_database(client, db_rows):
    response = client.get("/api/v1/population", params={"page_size": 100})
    for item in response.json()["items"]:
        assert item["population_rank"] == _rank_of(db_rows, "population", item["province_code"])
        assert item["density_rank"] == _rank_of(db_rows, "population_density", item["province_code"])


def test_population_invalid_sort_field_returns_422(client):
    response = client.get("/api/v1/population", params={"sort_by": "foo"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_population_unknown_year_returns_404(client, database_engine):
    response = client.get("/api/v1/population", params={"year": 1999})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_rankings_return_descending_top_values(client, db_rows):
    response = client.get("/api/v1/population/rankings", params={"metric": "population", "limit": 10})
    assert response.status_code == 200
    body = response.json()
    values = [item["value"] for item in body["items"]]
    assert len(values) == 10
    assert values == sorted(values, reverse=True)
    assert values[0] == max(row["population"] for row in db_rows)
    assert [item["rank"] for item in body["items"]] == list(range(1, 11))


def test_rankings_ascending_density_starts_with_lowest(client, db_rows):
    response = client.get(
        "/api/v1/population/rankings",
        params={"metric": "population_density", "order": "asc", "limit": 1},
    )
    item = response.json()["items"][0]
    assert item["value"] == min(row["population_density"] for row in db_rows)


def test_rankings_invalid_metric_returns_422(client):
    response = client.get("/api/v1/population/rankings", params={"metric": "foo"})
    assert response.status_code == 422


def test_statistics_match_database_aggregates(client, db_rows):
    response = client.get("/api/v1/population/statistics")
    assert response.status_code == 200
    body = response.json()
    populations = [row["population"] for row in db_rows]
    densities = [row["population_density"] for row in db_rows]
    total_area = sum(row["area_km2"] for row in db_rows)

    assert body["province_count"] == 34
    assert body["total_population"] == sum(populations) == 102345200
    assert body["national_density"] == pytest.approx(sum(populations) / total_area)
    assert body["population"]["min"] == min(populations)
    assert body["population"]["max"] == max(populations)
    assert body["population"]["mean"] == pytest.approx(statistics_lib.mean(populations))
    assert body["population"]["median"] == pytest.approx(statistics_lib.median(populations))
    assert body["population_density"]["mean"] == pytest.approx(statistics_lib.mean(densities))
    assert body["population_density"]["median"] == pytest.approx(statistics_lib.median(densities))
    assert body["population_density"]["max_province"]["province_code"] == "01"


def test_overview_matches_statistics_and_top_provinces(client, db_rows):
    response = client.get("/api/v1/dashboard/overview")
    assert response.status_code == 200
    body = response.json()
    largest = max(db_rows, key=lambda row: row["population"])
    densest = max(db_rows, key=lambda row: row["population_density"])
    assert body["province_count"] == 34
    assert body["total_population"] == 102345200
    assert body["top_population"]["province_code"] == largest["province_code"]
    assert body["top_population"]["value"] == largest["population"]
    assert body["top_density"]["province_code"] == densest["province_code"]
    assert body["top_density"]["value"] == densest["population_density"]


def test_overview_unknown_year_returns_404_error_shape(client, database_engine):
    response = client.get("/api/v1/dashboard/overview", params={"year": 1999})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_detail_includes_ranks_and_province_count(client, db_rows):
    response = client.get("/api/v1/provinces/01")
    body = response.json()
    assert response.status_code == 200
    assert body["province_count"] == 34
    assert body["population_rank"] == _rank_of(db_rows, "population", "01")
    assert body["density_rank"] == _rank_of(db_rows, "population_density", "01") == 1
