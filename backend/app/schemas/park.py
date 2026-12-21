from pydantic import BaseModel

from app.schemas.data_source import SourceRef


class ParkItem(BaseModel):
    park_code: str
    name: str
    province_code: str
    status: str
    area_ha: float
    occupancy: float | None
    latitude: float
    longitude: float
    notes: str | None
    confidence_level: str
    source: SourceRef
