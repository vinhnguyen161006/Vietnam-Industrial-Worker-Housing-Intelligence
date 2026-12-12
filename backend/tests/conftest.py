import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

from app.core.config import get_settings
from app.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def database_engine():
    engine = create_engine(get_settings().database_url)
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except OperationalError:
        engine.dispose()
        pytest.skip("database not reachable")
    yield engine
    engine.dispose()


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
