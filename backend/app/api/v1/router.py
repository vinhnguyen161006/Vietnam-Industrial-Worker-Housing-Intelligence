from fastapi import APIRouter

from app.api.v1 import auth, communes, companies, dashboard, demand, data_sources, decision_support, geojson, health, market, parks, pois, population, provinces, quality, scoring, tiles

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(provinces.router)
api_router.include_router(communes.router)
api_router.include_router(quality.router)
api_router.include_router(parks.router)
api_router.include_router(pois.router)
api_router.include_router(market.router)
api_router.include_router(companies.router)
api_router.include_router(demand.router)
api_router.include_router(scoring.router)
api_router.include_router(population.router)
api_router.include_router(dashboard.router)
api_router.include_router(decision_support.router)
api_router.include_router(geojson.router)
api_router.include_router(tiles.router)
api_router.include_router(data_sources.router)
