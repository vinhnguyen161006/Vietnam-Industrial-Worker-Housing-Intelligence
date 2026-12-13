import pytest
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.models import DataSource, PopulationStatistic, Province


@pytest.fixture(scope="module")
def session():
    engine = create_engine(get_settings().database_url)
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except OperationalError:
        pytest.skip("database not reachable")
    factory = sessionmaker(bind=engine)
    with factory() as db:
        yield db
    engine.dispose()


def test_34_provinces_imported(session):
    assert session.scalar(select(func.count()).select_from(Province)) == 34


def test_all_geometries_valid_and_srid_4326(session):
    invalid = session.scalar(text("SELECT count(*) FROM provinces WHERE NOT ST_IsValid(geometry)"))
    srids = session.scalar(text("SELECT count(DISTINCT ST_SRID(geometry)) FROM provinces WHERE ST_SRID(geometry) = 4326"))
    assert invalid == 0
    assert srids == 1


def test_population_matches_national_total(session):
    total = session.scalar(select(func.sum(PopulationStatistic.population)))
    assert abs(total - 102_345_300) <= 1_000


def test_every_population_row_links_to_source(session):
    orphan = session.scalar(
        select(func.count())
        .select_from(PopulationStatistic)
        .outerjoin(DataSource, DataSource.id == PopulationStatistic.source_id)
        .where(DataSource.id.is_(None))
    )
    assert orphan == 0


def test_duplicate_population_row_is_rejected(session):
    existing = session.scalars(select(PopulationStatistic).limit(1)).one()
    duplicate = PopulationStatistic(
        province_code=existing.province_code,
        statistical_year=existing.statistical_year,
        population=existing.population,
        area_km2=existing.area_km2,
        population_density=existing.population_density,
        source_id=existing.source_id,
    )
    session.add(duplicate)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_non_positive_population_is_rejected(session):
    existing = session.scalars(select(PopulationStatistic).limit(1)).one()
    session.add(
        PopulationStatistic(
            province_code=existing.province_code,
            statistical_year=2099,
            population=0,
            area_km2=existing.area_km2,
            population_density=0,
            source_id=existing.source_id,
        )
    )
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_unknown_data_status_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE data_sources SET data_status = 'unknown' WHERE id = (SELECT min(id) FROM data_sources)"))
        session.commit()
    session.rollback()


def test_unknown_unit_type_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE provinces SET unit_type = 'district' WHERE province_code = '01'"))
        session.commit()
    session.rollback()


def test_duplicate_province_code_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE provinces SET province_code = '01' WHERE province_code = '79'"))
        session.commit()
    session.rollback()


def test_deleting_referenced_data_source_is_restricted(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "DELETE FROM data_sources WHERE id = "
                "(SELECT geometry_source_id FROM provinces WHERE province_code = '01')"
            )
        )
        session.commit()
    session.rollback()


def test_population_row_without_province_is_rejected(session):
    source_id = session.scalar(text("SELECT min(id) FROM data_sources"))
    session.add(
        PopulationStatistic(
            province_code="99",
            statistical_year=2099,
            population=1,
            area_km2=1,
            population_density=1,
            source_id=source_id,
        )
    )
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_commune_unknown_unit_type_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE communes SET unit_type = 'district' WHERE commune_code = '07210'"))
        session.commit()
    session.rollback()


def test_duplicate_commune_code_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE communes SET commune_code = '07210' WHERE commune_code = '07228'"))
        session.commit()
    session.rollback()


def test_unknown_commune_confidence_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE communes SET confidence_level = 'Z' WHERE commune_code = '07210'"))
        session.commit()
    session.rollback()


def test_non_positive_commune_population_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE communes SET population = 0 WHERE commune_code = '07210'"))
        session.commit()
    session.rollback()


def test_province_with_communes_cannot_be_deleted(session):
    with pytest.raises(IntegrityError):
        session.execute(text("DELETE FROM provinces WHERE province_code = '24'"))
        session.commit()
    session.rollback()


def test_commune_without_province_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("UPDATE communes SET province_code = '99' WHERE commune_code = '07210'"))
        session.commit()
    session.rollback()


def test_unknown_quality_status_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text("INSERT INTO data_quality (check_name, scope, status, message) VALUES ('test', 'national', 'bad', 'x')")
        )
        session.commit()
    session.rollback()


def test_duplicate_quality_check_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO data_quality (check_name, scope, status, message) "
                "VALUES ('commune_total', 'national', 'pass', 'duplicate')"
            )
        )
        session.commit()
    session.rollback()


def test_unknown_history_level_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO administrative_history (level, code, from_version, to_version, change_type, source_id) "
                "SELECT 'district', '01', '2025-07-01', '2026-09-20', 'identity', min(id) FROM data_sources"
            )
        )
        session.commit()
    session.rollback()


POINT_SQL = "(SELECT ST_PointOnSurface(geometry) FROM provinces WHERE province_code = '24')"
SOURCE_SQL = "(SELECT min(id) FROM data_sources)"


def park_insert(**overrides):
    values = {
        "park_code": "'TEST-C1'",
        "province_code": "'24'",
        "status": "'operating'",
        "area_ha": "100",
        "occupancy": "0.5",
        "confidence_level": "'B'",
        **overrides,
    }
    return (
        "INSERT INTO industrial_parks (park_code, province_code, name, status, area_ha, occupancy, location, source_id, confidence_level) "
        f"VALUES ({values['park_code']}, {values['province_code']}, 'x', {values['status']}, {values['area_ha']}, "
        f"{values['occupancy']}, {POINT_SQL}, {SOURCE_SQL}, {values['confidence_level']})"
    )


@pytest.mark.parametrize(
    "overrides",
    [
        {"status": "'closed'"},
        {"area_ha": "0"},
        {"occupancy": "1.5"},
        {"confidence_level": "'Z'"},
        {"province_code": "'99'"},
    ],
)
def test_invalid_park_rows_are_rejected(session, overrides):
    with pytest.raises(IntegrityError):
        session.execute(text(park_insert(**overrides)))
        session.commit()
    session.rollback()


def test_duplicate_park_code_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text(park_insert()))
        session.execute(text(park_insert()))
        session.commit()
    session.rollback()


def test_park_without_location_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO industrial_parks (park_code, province_code, name, status, area_ha, source_id, confidence_level) "
                f"VALUES ('TEST-C2', '24', 'x', 'operating', 10, {SOURCE_SQL}, 'B')"
            )
        )
        session.commit()
    session.rollback()


@pytest.mark.parametrize("units, rent", [(0, "NULL"), (10, "0"), (10, "-5")])
def test_invalid_housing_rows_are_rejected(session, units, rent):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO housing_projects (project_code, province_code, name, units, status, rent_vnd_month, location, source_id, confidence_level) "
                f"VALUES ('TEST-C3', '24', 'x', {units}, 'operating', {rent}, {POINT_SQL}, {SOURCE_SQL}, 'B')"
            )
        )
        session.commit()
    session.rollback()


def test_housing_with_unknown_commune_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO housing_projects (project_code, province_code, commune_code, name, units, status, location, source_id, confidence_level) "
                f"VALUES ('TEST-C4', '24', '99999', 'x', 10, 'operating', {POINT_SQL}, {SOURCE_SQL}, 'B')"
            )
        )
        session.commit()
    session.rollback()


def test_rent_range_must_not_be_inverted(session):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO rental_prices (province_code, unit_type, min_vnd, max_vnd, effective_date, source_id, confidence_level) "
                f"VALUES ('24', 'x', 3000000, 1000000, '2024-01-01', {SOURCE_SQL}, 'B')"
            )
        )
        session.commit()
    session.rollback()


@pytest.mark.parametrize("workers, share", [(0, "NULL"), (100, "1.5"), (100, "-0.1")])
def test_invalid_province_workers_are_rejected(session, workers, share):
    with pytest.raises(IntegrityError):
        session.execute(
            text(
                "INSERT INTO province_workers (province_code, year, workers, out_of_province_share, source_id, confidence_level) "
                f"VALUES ('24', 2025, {workers}, {share}, {SOURCE_SQL}, 'B')"
            )
        )
        session.commit()
    session.rollback()


def test_unknown_etl_run_status_is_rejected(session):
    with pytest.raises(IntegrityError):
        session.execute(text("INSERT INTO etl_runs (step, status) VALUES ('test', 'bad')"))
        session.commit()
    session.rollback()


def test_province_with_parks_cannot_be_deleted(session):
    session.execute(text(park_insert(park_code="'TEST-C5'")))
    with pytest.raises(IntegrityError):
        session.execute(text("DELETE FROM provinces WHERE province_code = '24'"))
        session.commit()
    session.rollback()
