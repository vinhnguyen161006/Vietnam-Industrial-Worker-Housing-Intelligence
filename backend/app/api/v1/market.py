from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.market import ProvinceMarket
from app.services import market_service

router = APIRouter(prefix="/market", tags=["market"])


@router.get("/summary", response_model=ProvinceMarket)
def read_market_summary(db: Session = Depends(get_db)) -> ProvinceMarket:
    return market_service.province_market(db)
