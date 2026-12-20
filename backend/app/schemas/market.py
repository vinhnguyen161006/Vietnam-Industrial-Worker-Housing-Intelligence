from pydantic import BaseModel


class MarketProfile(BaseModel):
    population: int | None
    area_km2: float
    density: float | None
    poi_counts: dict[str, int]
    poi_total: int
    companies: int
    parks: int
    road_km: dict[str, float]


class CommuneMarket(MarketProfile):
    commune_code: str
    commune_name: str
    unit_type: str


class ProvinceMarket(MarketProfile):
    province_code: str
    province_name: str
    communes: int
