from fastapi import APIRouter

from app.api.v1 import analytics, auth, communes, companies, data_sources, demand, geojson, health, housing, parks, platform, pois, quality, scoring, tiles

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(communes.router)
api_router.include_router(quality.router)
api_router.include_router(parks.router)
api_router.include_router(pois.router)
api_router.include_router(analytics.router)
api_router.include_router(platform.router)
api_router.include_router(companies.router)
api_router.include_router(housing.router)
api_router.include_router(demand.router)
api_router.include_router(scoring.router)
api_router.include_router(geojson.router)
api_router.include_router(tiles.router)
api_router.include_router(data_sources.router)
