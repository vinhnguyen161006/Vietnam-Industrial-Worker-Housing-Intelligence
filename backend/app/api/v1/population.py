from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.population import (
    PopulationPage,
    PopulationStatistics,
    RankingMetric,
    RankingResponse,
    SortField,
    SortOrder,
    UnitType,
)
from app.services import population_service

router = APIRouter(prefix="/population", tags=["population"])

Year = Annotated[int | None, Query(ge=1900, le=2100, description="Statistical year, defaults to the latest")]


@router.get("", response_model=PopulationPage, responses={404: {"model": ErrorResponse}})
def list_population(
    q: Annotated[str | None, Query(max_length=100, description="Name or code fragment")] = None,
    unit_type: Annotated[UnitType | None, Query(description="Filter by unit type")] = None,
    year: Year = None,
    sort_by: Annotated[SortField, Query(description="Sort field")] = "province_code",
    order: Annotated[SortOrder, Query(description="Sort direction")] = "asc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    db: Session = Depends(get_db),
) -> PopulationPage:
    resolved = population_service.resolve_year(db, year)
    return population_service.list_population(db, q, unit_type, resolved, sort_by, order, page, page_size)


@router.get("/rankings", response_model=RankingResponse, responses={404: {"model": ErrorResponse}})
def read_rankings(
    metric: Annotated[RankingMetric, Query(description="Metric to rank by")] = "population",
    order: Annotated[SortOrder, Query(description="desc for highest first")] = "desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
    year: Year = None,
    db: Session = Depends(get_db),
) -> RankingResponse:
    resolved = population_service.resolve_year(db, year)
    return population_service.rankings(db, metric, order, limit, resolved)


@router.get("/statistics", response_model=PopulationStatistics, responses={404: {"model": ErrorResponse}})
def read_statistics(year: Year = None, db: Session = Depends(get_db)) -> PopulationStatistics:
    resolved = population_service.resolve_year(db, year)
    return population_service.statistics(db, resolved)
