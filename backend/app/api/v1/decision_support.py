from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.decision_support import CompareRequest, ScoreResponse, ScoreWeights
from app.services import decision_support_service, population_service

router = APIRouter(prefix="/decision-support", tags=["decision-support"])


@router.get("/rankings", response_model=ScoreResponse, responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}})
def read_rankings(
    weights: Annotated[ScoreWeights, Query()],
    year: Annotated[int | None, Query(ge=1900, le=2100, description="Statistical year, defaults to the latest")] = None,
    db: Session = Depends(get_db),
) -> ScoreResponse:
    resolved = population_service.resolve_year(db, year)
    return decision_support_service.score_provinces(db, resolved, weights)


@router.post("/compare", response_model=ScoreResponse, responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}})
def compare_provinces(payload: CompareRequest, db: Session = Depends(get_db)) -> ScoreResponse:
    resolved = population_service.resolve_year(db, payload.year)
    return decision_support_service.compare(db, resolved, payload.province_codes, payload.weights)
