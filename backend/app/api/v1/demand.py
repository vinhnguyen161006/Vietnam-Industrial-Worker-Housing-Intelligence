from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.demand import DemandResponse, ProvinceDemandList
from app.services import demand_service
from app.services.demand_service import DemandParameters

router = APIRouter(prefix="/demand", tags=["demand"])


@router.get("", response_model=DemandResponse, responses={404: {"model": ErrorResponse}})
def read_demand(
    province: Annotated[str, Query(pattern=r"^\d{2}$", description="Two-digit province code")],
    r: Annotated[float, Query(ge=0, le=1, description="Share of out-of-province workers who rent (level D)")] = 0.6,
    threshold_km: Annotated[float, Query(gt=0, le=100, alias="T", description="Distance threshold in km (level D)")] = 30.0,
    k: Annotated[float | None, Query(ge=1, le=3, description="Road tortuosity factor; omit to use the measured value (level C)")] = None,
    persons_per_unit: Annotated[float, Query(gt=0, le=10, description="Persons per housing unit (level D)")] = 2.5,
    m: Annotated[float | None, Query(ge=0, le=1, description="Out-of-province share override")] = None,
    workers: Annotated[float | None, Query(gt=0, description="Province worker total override")] = None,
    db: Session = Depends(get_db),
) -> DemandResponse:
    parameters = DemandParameters(
        rent_share=r, threshold_km=threshold_km, tortuosity=k, persons_per_unit=persons_per_unit, out_of_province_share=m, workers=workers
    )
    return demand_service.compute_demand(db, province, parameters)


@router.get("/provinces", response_model=ProvinceDemandList)
def read_province_demand(
    r: Annotated[float, Query(ge=0, le=1, description="Share of out-of-province workers who rent (level D)")] = 0.6,
    threshold_km: Annotated[float, Query(gt=0, le=100, alias="T", description="Distance threshold in km (level D)")] = 30.0,
    k: Annotated[float | None, Query(ge=1, le=3, description="Road tortuosity factor; omit to use the measured value (level C)")] = None,
    persons_per_unit: Annotated[float, Query(gt=0, le=10, description="Persons per housing unit (level D)")] = 2.5,
    db: Session = Depends(get_db),
) -> ProvinceDemandList:
    parameters = DemandParameters(rent_share=r, threshold_km=threshold_km, tortuosity=k, persons_per_unit=persons_per_unit)
    return demand_service.province_summaries(db, parameters)
