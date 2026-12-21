from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.gis.geojson import (
    company_feature_collection,
    commune_feature_collection,
    housing_feature_collection,
    park_feature_collection,
    poi_feature_collection,
    province_feature_collection,
)
from app.schemas.analytics import IndustryCode, LocationType
from app.schemas.poi import PoiCategory
from app.services.spatial import parse_bbox
from app.services.commune_service import ensure_province

router = APIRouter(prefix="/geojson", tags=["geojson"])


@router.get("/provinces")
def read_province_geojson(
    response: Response,
    tolerance: Annotated[float, Query(ge=0, le=0.05, description="Simplification tolerance in degrees")] = 0.002,
    precision: Annotated[int, Query(ge=3, le=7, description="Decimal digits per coordinate")] = 5,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=3600"
    return province_feature_collection(db, tolerance, precision)


@router.get("/communes")
def read_commune_geojson(
    response: Response,
    province: Annotated[str, Query(pattern=r"^\d{2}$", description="Two-digit province code")],
    tolerance: Annotated[float, Query(ge=0, le=0.05, description="Simplification tolerance in degrees")] = 0.0005,
    precision: Annotated[int, Query(ge=3, le=7, description="Decimal digits per coordinate")] = 5,
    outline: Annotated[bool, Query(description="Include the province outline built from the simplified communes")] = True,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_province(db, province)
    response.headers["Cache-Control"] = "public, max-age=3600"
    return commune_feature_collection(db, province, tolerance, precision, outline)


@router.get("/parks")
def read_park_geojson(
    response: Response,
    province: Annotated[str, Query(pattern=r"^\d{2}$", description="Two-digit province code")],
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_province(db, province)
    response.headers["Cache-Control"] = "public, max-age=3600"
    return park_feature_collection(db, province)


@router.get("/housing")
def read_housing_geojson(
    response: Response,
    province: Annotated[str, Query(pattern=r"^\d{2}$", description="Two-digit province code")],
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ensure_province(db, province)
    response.headers["Cache-Control"] = "public, max-age=3600"
    return housing_feature_collection(db, province)


@router.get("/pois")
def read_poi_geojson(
    response: Response,
    category: Annotated[PoiCategory | None, Query()] = None,
    commune: Annotated[str | None, Query(pattern=r"^\d{5}$")] = None,
    bbox: Annotated[str | None, Query(description="minLng,minLat,maxLng,maxLat")] = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=300"
    return poi_feature_collection(db, category, commune, parse_bbox(bbox))


@router.get("/companies")
def read_company_geojson(
    response: Response,
    industry: IndustryCode | None = None,
    commune: Annotated[str | None, Query(pattern=r"^\d{5}$")] = None,
    location_type: LocationType | None = None,
    bbox: Annotated[str | None, Query(description="minLng,minLat,maxLng,maxLat")] = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=300"
    return company_feature_collection(db, industry, commune, location_type, parse_bbox(bbox))
