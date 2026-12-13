import pytest
from sqlalchemy import text

from app.etl.validation import EXPECTED_PROVINCE_CODES


@pytest.fixture
def connection(database_engine):
    with database_engine.connect() as conn:
        yield conn


def test_province_codes_match_expected_set(connection):
    codes = {row[0] for row in connection.execute(text("SELECT province_code FROM provinces"))}
    assert codes == set(EXPECTED_PROVINCE_CODES)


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
    assert stats == set(EXPECTED_PROVINCE_CODES)


KNOWN_AREA_GAPS = {"56": 0.45, "22": 0.10, "96": 0.05, "31": 0.04, "48": 0.03, "37": 0.03, "82": 0.03}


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
    assert len(rows) == 34
    for code, stat_area, gis_area in rows:
        gap = abs(gis_area - stat_area) / stat_area
        assert gap < KNOWN_AREA_GAPS.get(code, 0.02), code


def test_positive_area_gaps_come_from_offshore_special_zones(connection):
    rows = connection.execute(
        text(
            """
            SELECT p.province_code, s.area_km2::float AS stat_area,
                   ST_Area(p.geometry::geography) / 1000000.0 AS gis_area,
                   (SELECT sum(ST_Area(c.geometry::geography)) / 1000000.0 FROM communes c
                    WHERE c.province_code = p.province_code AND c.unit_type = 'special_zone') AS zone_area
            FROM provinces p
            JOIN population_statistics s ON s.province_code = p.province_code
            WHERE s.statistical_year = (SELECT max(statistical_year) FROM population_statistics)
              AND p.province_code IN ('56', '48')
            """
        )
    ).all()
    assert len(rows) == 2
    for code, stat_area, gis_area, zone_area in rows:
        assert gis_area > stat_area, code
        assert gis_area - zone_area < stat_area, code


def test_area_gaps_above_two_percent_are_exactly_the_known_coastal_set(connection):
    rows = connection.execute(
        text(
            """
            SELECT p.province_code
            FROM provinces p
            JOIN population_statistics s ON s.province_code = p.province_code
            WHERE s.statistical_year = (SELECT max(statistical_year) FROM population_statistics)
              AND abs(ST_Area(p.geometry::geography) / 1000000.0 - s.area_km2::float) / s.area_km2::float >= 0.02
            """
        )
    ).all()
    assert {row[0] for row in rows} == set(KNOWN_AREA_GAPS)


def test_label_point_lies_inside_every_province(connection):
    outside = connection.execute(
        text("SELECT count(*) FROM provinces WHERE NOT ST_Contains(geometry, ST_PointOnSurface(geometry))")
    ).scalar()
    assert outside == 0


def test_total_area_matches_national_figure(connection):
    total = connection.execute(
        text(
            "SELECT sum(area_km2)::float FROM population_statistics "
            "WHERE statistical_year = (SELECT max(statistical_year) FROM population_statistics)"
        )
    ).scalar()
    assert 330_000 <= total <= 332_000


def test_density_equals_population_over_area(connection):
    worst = connection.execute(
        text(
            "SELECT max(abs(population_density::float - population::float / area_km2::float)) "
            "FROM population_statistics"
        )
    ).scalar()
    assert worst <= 0.01
