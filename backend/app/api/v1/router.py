from fastapi import APIRouter

from app.api.v1 import data_sources, geojson, health, provinces

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(provinces.router)
api_router.include_router(geojson.router)
api_router.include_router(data_sources.router)
