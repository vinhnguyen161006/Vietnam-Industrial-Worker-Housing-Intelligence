from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.database.session import get_db
from app.main import app


class FailingSession:
    def execute(self, *args, **kwargs):
        raise OperationalError("SELECT 1", {}, Exception("down"))

    def rollback(self):
        return None


def test_health_reports_degraded_when_database_is_down():
    app.dependency_overrides[get_db] = lambda: FailingSession()
    try:
        response = TestClient(app).get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {
        "status": "degraded",
        "database": "unavailable",
        "postgis_version": None,
    }
