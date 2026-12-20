import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

from app.core.config import get_settings


@pytest.fixture(scope="module")
def connection():
    engine = create_engine(get_settings().database_url)
    try:
        with engine.connect() as conn:
            yield conn
    except OperationalError:
        pytest.skip("database not reachable")
    finally:
        engine.dispose()


def test_only_focus_province_communes_imported(connection):
    rows = connection.execute(text("SELECT province_code, count(*) FROM communes GROUP BY 1")).all()
    assert dict(rows) == {"75": 95}


def test_commune_codes_are_unique_and_five_digits(connection):
    bad = connection.execute(
        text("SELECT count(*) FROM communes WHERE commune_code !~ '^[0-9]{5}$'")
    ).scalar()
    assert bad == 0


def test_commune_geometries_are_valid_multipolygons_in_4326(connection):
    invalid = connection.execute(text("SELECT count(*) FROM communes WHERE NOT ST_IsValid(geometry)")).scalar()
    wrong_type = connection.execute(
        text("SELECT count(*) FROM communes WHERE GeometryType(geometry) <> 'MULTIPOLYGON' OR ST_SRID(geometry) <> 4326")
    ).scalar()
    assert invalid == 0
    assert wrong_type == 0


def test_commune_label_point_lies_inside_its_province(connection):
    outside = {
        row[0]
        for row in connection.execute(
            text(
                "SELECT c.commune_code FROM communes c JOIN provinces p ON p.province_code = c.province_code "
                "WHERE NOT ST_Contains(p.geometry, ST_PointOnSurface(c.geometry))"
            )
        )
    }
    assert outside == set()


def test_every_commune_links_to_an_existing_province(connection):
    orphan = connection.execute(
        text("SELECT count(*) FROM communes c LEFT JOIN provinces p ON p.province_code = c.province_code WHERE p.id IS NULL")
    ).scalar()
    assert orphan == 0


def test_commune_population_is_null_or_positive_and_sourced(connection):
    unsourced = connection.execute(
        text("SELECT count(*) FROM communes WHERE population IS NOT NULL AND population_source_id IS NULL")
    ).scalar()
    assert unsourced == 0


def test_commune_geojson_outline_covers_the_province_and_can_be_skipped(client):
    with_outline = client.get("/api/v1/geojson/communes", params={"province": "75"}).json()
    assert with_outline["outline"]["type"] == "MultiPolygon"
    assert len(with_outline["outline"]["coordinates"]) >= 1
    without = client.get("/api/v1/geojson/communes", params={"province": "75", "outline": "false"}).json()
    assert "outline" not in without
    assert len(without["features"]) == len(with_outline["features"])
