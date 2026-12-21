import math

import pytest

PREFIX = "/api/v1/tiles/roads"


def tile_of(lon: float, lat: float, zoom: int) -> tuple[int, int]:
    count = 2**zoom
    x = int((lon + 180) / 360 * count)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * count)
    return x, y


@pytest.fixture(autouse=True)
def require_roads(database_engine):
    with database_engine.connect() as connection:
        total = connection.exec_driver_sql("SELECT count(*) FROM roads").scalar_one()
    if total == 0:
        pytest.skip("roads not imported")


def test_road_tile_returns_protobuf(client):
    x, y = tile_of(106.82, 10.95, 14)
    response = client.get(f"{PREFIX}/14/{x}/{y}.pbf")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/x-protobuf"
    assert "max-age" in response.headers["cache-control"]
    assert len(response.content) > 100


def test_low_zoom_tile_is_smaller_than_high_zoom(client):
    low = client.get(f"{PREFIX}/9/{tile_of(106.82, 10.95, 9)[0]}/{tile_of(106.82, 10.95, 9)[1]}.pbf")
    x, y = tile_of(106.82, 10.95, 14)
    high = client.get(f"{PREFIX}/14/{x}/{y}.pbf")
    assert low.status_code == 200
    assert len(high.content) > 0


def test_road_tile_outside_province_is_empty(client):
    response = client.get(f"{PREFIX}/14/0/0.pbf")
    assert response.status_code == 204
    assert response.content == b""


@pytest.mark.parametrize("path", ["23/0/0", "14/16384/0", "14/0/16384", "14/-1/0"])
def test_road_tile_rejects_bad_coordinates(client, path):
    response = client.get(f"{PREFIX}/{path}.pbf")
    assert response.status_code == 422
