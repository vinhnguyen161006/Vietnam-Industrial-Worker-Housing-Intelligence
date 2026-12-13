from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import Page
from app.schemas.commune import QualityCheck
from app.services import commune_service

router = APIRouter(prefix="/quality", tags=["quality"])


@router.get("", response_model=Page[QualityCheck])
def list_quality_checks(
    scope: Annotated[str | None, Query(max_length=32, description="For example national or province:24")] = None,
    status: Annotated[Literal["pass", "warn", "fail"] | None, Query(description="Filter by check status")] = None,
    db: Session = Depends(get_db),
) -> Page[QualityCheck]:
    return commune_service.list_quality_checks(db, scope, status)
