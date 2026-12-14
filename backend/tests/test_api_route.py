import pytest
from sqlalchemy import text

PREFIX = "/api/v1"
NEAREST_SQL = text("SELECT commune_code FROM commune_access ORDER BY metres LIMIT 1")
CALIBRATION_SQL = text("SELECT k_median FROM road_calibration WHERE province_code = '24'")


@pytest.fixture(scope="module")
def commune_with_park(database_engine) -> str:
    with database_engine.connect() as connection:
        code = connection.execute(NEAREST_SQL).scalar()
    if code is None:
        pytest.skip("no commune_access rows; run the import first")
    return code


def test_nearest_park_returns_the_closest_park_with_both_points(client, commune_with_park) -> None:
    response = client.get(f"{PREFIX}/communes/{commune_with_park}/nearest-park")
    assert response.status_code == 200
    body = response.json()
    assert body["commune_code"] == commune_with_park
    assert 0 <= body["straight_m"] <= 120000
    for point in (body["commune"], body["park"]):
        assert 8 <= point["lat"] <= 24
        assert 102 <= point["lng"] <= 110


def test_nearest_park_is_404_for_unknown_commune(client) -> None:
    response = client.get(f"{PREFIX}/communes/99999/nearest-park")
    assert response.status_code == 404


def test_demand_without_k_uses_measured_factor(client, database_engine) -> None:
    with database_engine.connect() as connection:
        measured = connection.execute(CALIBRATION_SQL).scalar()
    response = client.get(f"{PREFIX}/demand", params={"province": "24"})
    assert response.status_code == 200
    tortuosity = next(item for item in response.json()["assumptions"] if item["name"] == "tortuosity")
    if measured is None:
        assert tortuosity["level"] == "D"
        assert tortuosity["value"] == pytest.approx(1.3)
    else:
        assert tortuosity["level"] == "C"
        assert tortuosity["value"] == pytest.approx(float(measured))


def test_demand_with_explicit_k_is_a_user_assumption(client) -> None:
    response = client.get(f"{PREFIX}/demand", params={"province": "24", "k": 1.0})
    tortuosity = next(item for item in response.json()["assumptions"] if item["name"] == "tortuosity")
    assert tortuosity["level"] == "D"
    assert tortuosity["value"] == pytest.approx(1.0)
    assert tortuosity["origin"] == "user input"
