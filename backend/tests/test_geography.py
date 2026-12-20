import pytest
from sqlalchemy import text

from app.core.config import get_settings


@pytest.fixture
def connection(database_engine):
    with database_engine.connect() as conn:
        yield conn


def test_province_codes_match_expected_set(connection):
    codes = {row[0] for row in connection.execute(text("SELECT province_code FROM provinces"))}
    assert codes == {get_settings().focus_province}


def test_statistics_codes_match_provinces_for_latest_year(connection):
    stats = {
        row[0]
        for row in connection.execute(
            text(
                "SELECT province_code FROM population_statistics "
                "WHERE statistical_year = (SELECT max(statistical_year) FROM population_statistics)"
            )
        )
    }
    assert stats == {get_settings().focus_province}


def test_gis_area_agrees_with_statistical_area(connection):
    rows = connection.execute(
        text(
            """
            SELECT p.province_code, s.area_km2::float AS stat_area,
                   ST_Area(p.geometry::geography) / 1000000.0 AS gis_area
            FROM provinces p
            JOIN population_statistics s ON s.province_code = p.province_code
            WHERE s.statistical_year = (SELECT max(statistical_year) FROM population_statistics)
            """
        )
    ).all()
    assert len(rows) == 1
    for code, stat_area, gis_area in rows:
        assert abs(gis_area - stat_area) / stat_area < 0.02, code


def test_label_point_lies_inside_every_province(connection):
    outside = connection.execute(
        text("SELECT count(*) FROM provinces WHERE NOT ST_Contains(geometry, ST_PointOnSurface(geometry))")
    ).scalar()
    assert outside == 0


def test_focus_province_area_is_about_12700_km2(connection):
    total = connection.execute(
        text(
            "SELECT sum(area_km2)::float FROM population_statistics "
            "WHERE statistical_year = (SELECT max(statistical_year) FROM population_statistics)"
        )
    ).scalar()
    assert 12_000 <= total <= 13_500


def test_density_equals_population_over_area(connection):
    worst = connection.execute(
        text(
            "SELECT max(abs(population_density::float - population::float / area_km2::float)) "
            "FROM population_statistics"
        )
    ).scalar()
    assert worst <= 0.01
