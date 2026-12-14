from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.scoring import (
    ProvinceScoreList,
    ScoredCommune,
    ScoreRequest,
    ScoreResponse,
    SensitivityRequest,
    SensitivityResponse,
)
from app.services import scoring_service

router = APIRouter(tags=["scoring"])


@router.post("/score", response_model=ScoreResponse)
def score_communes(request: ScoreRequest, db: Session = Depends(get_db)) -> ScoreResponse:
    return scoring_service.score(db, request)


@router.post("/score/provinces", response_model=ProvinceScoreList)
def score_provinces(request: ScoreRequest, db: Session = Depends(get_db)) -> ProvinceScoreList:
    return scoring_service.province_scores(db, request)


@router.get(
    "/communes/{commune_code}/breakdown", response_model=ScoredCommune, responses={404: {"model": ErrorResponse}}
)
def read_breakdown(
    commune_code: Annotated[str, Path(pattern=r"^\d{5}$")], db: Session = Depends(get_db)
) -> ScoredCommune:
    response = scoring_service.score(db, ScoreRequest(commune=commune_code, top_n=1))
    if response.selected is None:
        raise HTTPException(status_code=404, detail=f"Commune {commune_code} is not one of the scored communes")
    return response.selected


@router.post("/sensitivity", response_model=SensitivityResponse, responses={404: {"model": ErrorResponse}})
def read_sensitivity(request: SensitivityRequest, db: Session = Depends(get_db)) -> SensitivityResponse:
    try:
        return scoring_service.commune_sensitivity(db, request)
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
