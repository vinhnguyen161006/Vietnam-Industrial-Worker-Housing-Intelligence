from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import Page
from app.schemas.company import CompanyItem
from app.services import company_service

router = APIRouter(tags=["companies"])


@router.get("/companies", response_model=Page[CompanyItem])
def list_companies(
    park: Annotated[str | None, Query(pattern=r"^[0-9A-Za-z-]{1,32}$")] = None,
    commune: Annotated[str | None, Query(pattern=r"^\d{5}$")] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=500)] = 100,
    db: Session = Depends(get_db),
) -> Page[CompanyItem]:
    return company_service.list_companies(db, park, commune, q, page, page_size)
