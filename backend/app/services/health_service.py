from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.schemas.health import HealthResponse


def check_health(db: Session) -> HealthResponse:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return HealthResponse(status="degraded", database="unavailable")

    try:
        postgis_version = db.execute(text("SELECT PostGIS_Version()")).scalar()
    except SQLAlchemyError:
        db.rollback()
        postgis_version = None

    return HealthResponse(status="ok", database="ok", postgis_version=postgis_version)
