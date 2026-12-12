from fastapi import APIRouter

from app.api.v1 import dashboard, data_sources, decision_support, geojson, health, population, provinces

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(provinces.router)
api_router.include_router(population.router)
api_router.include_router(dashboard.router)
api_router.include_router(decision_support.router)
api_router.include_router(geojson.router)
api_router.include_router(data_sources.router)
