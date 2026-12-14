from pydantic import BaseModel

from app.schemas.province import LatLng


class NearestPark(BaseModel):
    commune_code: str
    commune_name: str
    park_code: str
    park_name: str
    straight_m: float
    commune: LatLng
    park: LatLng
