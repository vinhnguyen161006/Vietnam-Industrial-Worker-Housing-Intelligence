from statistics import median

import pytest
from shapely.geometry import shape

PREFIX = "/api/v1"
PILOT = "26041"


@pytest.fixture
def grid(client, database_engine):
    with database_engine.connect() as connection:
        if not connection.exec_driver_sql("SELECT count(*) FROM grid_cells").scalar_one():
            pytest.skip("grid not loaded")
    return client.get(f"{PREFIX}/communes/{PILOT}/grid", params={"group": "cafe"}).json()


def test_cells_add_up_to_the_commune_population(grid, database_engine):
    with database_engine.connect() as connection:
        total = float(connection.exec_driver_sql("SELECT sum(population) FROM grid_cells WHERE commune_code = '26041'").scalar_one())
    assert total == pytest.approx(grid["population"], abs=1)


def test_cells_lie_inside_the_commune(grid, database_engine):
    with database_engine.connect() as connection:
        outside = connection.exec_driver_sql(
            "SELECT count(*) FROM grid_cells g JOIN communes c USING (commune_code) "
            "WHERE ST_Area(ST_Difference(g.geometry, c.geometry)::geography) > 1"
        ).scalar_one()
    assert outside == 0
    assert all(shape(cell["polygon"]).is_valid for cell in grid["cells"])


def test_only_residential_cells_are_ranked(grid):
    ranked = [cell for cell in grid["cells"] if cell["rank"] is not None]
    assert sorted(cell["rank"] for cell in ranked) == list(range(1, len(ranked) + 1))
    assert all(0 <= cell["score"] <= 100 and cell["population"] >= 10 for cell in ranked)
    assert all(cell["population"] <= 10 for cell in grid["cells"] if cell["rank"] is None)


@pytest.mark.parametrize("group", ["grocery", "cafe", "pharmacy"])
def test_a_sliver_at_the_border_does_not_lead_the_ranking(client, grid, group):
    cells = client.get(f"{PREFIX}/communes/{PILOT}/grid", params={"group": group}).json()["cells"]
    ranked = sorted((cell for cell in cells if cell["rank"] is not None), key=lambda cell: cell["rank"])
    assert min(cell["population"] for cell in ranked[:10]) > median(cell["population"] for cell in ranked)


def test_cells_know_the_distance_to_the_nearest_school(grid):
    assert all(cell["school_m"] >= 0 for cell in grid["cells"])


def test_grid_rejects_unknown_input(client, grid):
    assert client.get(f"{PREFIX}/communes/26020/grid").status_code == 404
    assert client.get(f"{PREFIX}/communes/{PILOT}/grid", params={"group": "nope"}).status_code == 422
