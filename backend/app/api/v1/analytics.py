from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.analytics import (
    BusinessAnalytics,
    CompareRequest,
    CompareResponse,
    IndustryCode,
    LocationType,
    Overview,
    PoiAnalytics,
    PoiGroup,
    PopulationAnalytics,
    UnitType,
)
from app.schemas.common import ErrorResponse
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["analytics"])

CommuneFilter = Annotated[str | None, Query(pattern=r"^\d{5}$")]


@router.get("/overview", response_model=Overview)
def read_overview(db: Session = Depends(get_db)) -> Overview:
    return analytics_service.get_overview(db)


@router.get("/population", response_model=PopulationAnalytics, responses={404: {"model": ErrorResponse}})
def read_population(
    year: Annotated[int | None, Query(ge=1990, le=2100)] = None,
    unit_type: UnitType | None = None,
    min_density: Annotated[float | None, Query(ge=0)] = None,
    max_density: Annotated[float | None, Query(ge=0)] = None,
    min_population: Annotated[int | None, Query(ge=0)] = None,
    max_population: Annotated[int | None, Query(ge=0)] = None,
    db: Session = Depends(get_db),
) -> PopulationAnalytics:
    try:
        return analytics_service.population_analytics(db, year, unit_type, min_density, max_density, min_population, max_population)
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.get("/poi", response_model=PoiAnalytics, responses={404: {"model": ErrorResponse}})
def read_poi(
    group: PoiGroup | None = None,
    commune: CommuneFilter = None,
    source: Annotated[int | None, Query(ge=1)] = None,
    db: Session = Depends(get_db),
) -> PoiAnalytics:
    try:
        return analytics_service.poi_analytics(db, group, commune, source)
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.get("/business", response_model=BusinessAnalytics, responses={404: {"model": ErrorResponse}})
def read_business(
    industry: IndustryCode | None = None,
    commune: CommuneFilter = None,
    location_type: LocationType | None = None,
    db: Session = Depends(get_db),
) -> BusinessAnalytics:
    try:
        return analytics_service.business_analytics(db, industry, commune, location_type)
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.post("/compare", response_model=CompareResponse, responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}})
def compare_communes(payload: CompareRequest, db: Session = Depends(get_db)) -> CompareResponse:
    try:
        return analytics_service.compare(db, payload.communes)
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
