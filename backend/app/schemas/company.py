from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.analytics import IndustryCode, LocationType


class CompanyItem(BaseModel):
    id: int
    name: str
    industry: str | None
    industry_code: IndustryCode
    address: str | None
    tax_code: str | None
    park_code: str | None
    commune_code: str | None
    commune_name: str | None = None
    origin: Literal["manual", "osm", "admin"]
    location_type: LocationType
    location_precision: Literal["exact", "address", "park"]
    latitude: float
    longitude: float
    source_id: int
    source_name: str
    source_url: str
    source_date: date
    verified_at: datetime | None = None
    edited_at: datetime | None = None
    confidence_level: str


class CompanyUpdate(BaseModel):
    name: str | None = None
    industry: str | None = None
    industry_code: IndustryCode | None = None
    address: str | None = None
    tax_code: str | None = None
    location_type: LocationType | None = None
    latitude: float | None = None
    longitude: float | None = None
