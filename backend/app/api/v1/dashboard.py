from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.population import DashboardOverview
from app.services import population_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverview, responses={404: {"model": ErrorResponse}})
def read_overview(
    year: Annotated[int | None, Query(ge=1900, le=2100, description="Statistical year, defaults to the latest")] = None,
    db: Session = Depends(get_db),
) -> DashboardOverview:
    resolved = population_service.resolve_year(db, year)
    return population_service.overview(db, resolved)
