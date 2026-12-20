from typing import Literal

from pydantic import BaseModel

PoiCategory = Literal["education", "health", "finance", "food", "shopping", "accommodation", "public", "religion", "transport", "leisure"]


class PoiItem(BaseModel):
    id: int
    name: str | None
    category: PoiCategory
    subtype: str
    commune_code: str | None
    latitude: float
    longitude: float
    confidence_level: str
