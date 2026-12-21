from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

PoiCategory = Literal[
    "commercial",
    "healthcare",
    "education",
    "transportation",
    "financial",
    "food",
    "accommodation",
    "public_services",
    "religion",
    "industrial",
]


class PoiItem(BaseModel):
    id: int
    name: str | None
    category: PoiCategory
    subtype: str
    commune_code: str | None
    commune_name: str | None = None
    park_code: str | None = None
    latitude: float
    longitude: float
    source_id: int
    source_name: str
    source_url: str
    source_date: date
    verified_at: datetime | None = None
    edited_at: datetime | None = None
    confidence_level: str


class PoiUpdate(BaseModel):
    name: str | None = None
    category: PoiCategory | None = None
    subtype: str | None = None
    latitude: float | None = None
    longitude: float | None = None
