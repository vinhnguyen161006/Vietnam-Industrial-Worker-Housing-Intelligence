from typing import Literal

from pydantic import BaseModel


class CompanyItem(BaseModel):
    id: int
    name: str
    industry: str | None
    address: str | None
    park_code: str | None
    commune_code: str | None
    origin: Literal["manual", "osm"]
    location_precision: Literal["exact", "address", "park"]
    latitude: float
    longitude: float
    source_url: str
    confidence_level: str
