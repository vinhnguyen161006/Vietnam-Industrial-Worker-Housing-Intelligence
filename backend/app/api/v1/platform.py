from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ErrorResponse
from app.schemas.platform import (
    BufferRequest,
    BufferResponse,
    DatasetId,
    DatasetItem,
    DatasetQuality,
    DensityRequest,
    DensityResponse,
    GapValidation,
    HistoryItem,
    IsochroneRequest,
    IsochroneResponse,
    LayerInfo,
    MarketGapRequest,
    MarketGapResponse,
    RoadDetail,
    RouteRequest,
    RouteResponse,
    SearchResponse,
    SearchType,
    TargetGroupItem,
)
from app.services import dataset_service, directions, gap_validation, isochrone, road_service, search_service, spatial_service

router = APIRouter(tags=["platform"])

ALL_TYPES: list[SearchType] = ["commune", "poi", "company", "road"]


@router.get("/search", response_model=SearchResponse)
def search(
    q: Annotated[str, Query(min_length=1, max_length=100)],
    types: Annotated[list[SearchType] | None, Query()] = None,
    db: Session = Depends(get_db),
) -> SearchResponse:
    return SearchResponse(query=q, items=search_service.search(db, q.strip(), types or ALL_TYPES))


@router.get("/map/layers", response_model=list[LayerInfo])
def read_layers(db: Session = Depends(get_db)) -> list[LayerInfo]:
    return dataset_service.list_layers(db)


@router.get("/roads/{road_id}", response_model=RoadDetail, responses={404: {"model": ErrorResponse}})
def read_road(road_id: int, db: Session = Depends(get_db)) -> RoadDetail:
    road = road_service.get_road(db, road_id)
    if road is None:
        raise HTTPException(status_code=404, detail=f"Road {road_id} not found")
    return road


@router.get("/datasets", response_model=list[DatasetItem])
def list_datasets(db: Session = Depends(get_db)) -> list[DatasetItem]:
    return dataset_service.list_datasets(db)


@router.get("/datasets/{dataset_id}/quality", response_model=DatasetQuality)
def read_dataset_quality(dataset_id: DatasetId, db: Session = Depends(get_db)) -> DatasetQuality:
    return dataset_service.dataset_quality(db, dataset_id)


@router.get("/datasets/{dataset_id}/history", response_model=list[HistoryItem])
def read_dataset_history(dataset_id: DatasetId, db: Session = Depends(get_db)) -> list[HistoryItem]:
    return dataset_service.dataset_history(db, dataset_id)


@router.post("/spatial/buffer", response_model=BufferResponse, responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}})
def spatial_buffer(payload: BufferRequest, db: Session = Depends(get_db)) -> BufferResponse:
    try:
        return spatial_service.buffer_analysis(db, payload)
    except spatial_service.CenterNotFound as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except spatial_service.OutsideProvince as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post("/spatial/density", response_model=DensityResponse)
def spatial_density(payload: DensityRequest, db: Session = Depends(get_db)) -> DensityResponse:
    return spatial_service.density_analysis(db, payload)


@router.post("/spatial/market-gap", response_model=MarketGapResponse, responses={422: {"model": ErrorResponse}})
def spatial_market_gap(payload: MarketGapRequest, db: Session = Depends(get_db)) -> MarketGapResponse:
    return spatial_service.market_gap(db, payload)


@router.get("/spatial/target-groups", response_model=list[TargetGroupItem])
def list_target_groups(db: Session = Depends(get_db)) -> list[TargetGroupItem]:
    return spatial_service.list_target_groups(db)


@router.get("/spatial/market-gap/validation", response_model=GapValidation)
def read_gap_validation(db: Session = Depends(get_db)) -> GapValidation:
    return gap_validation.validate(db)


@router.post("/spatial/isochrone", response_model=IsochroneResponse, responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}})
def spatial_isochrone(payload: IsochroneRequest, db: Session = Depends(get_db)) -> IsochroneResponse:
    try:
        return isochrone.isochrone(db, payload)
    except spatial_service.CenterNotFound as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except (spatial_service.OutsideProvince, isochrone.RoadsNotLoaded) as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post("/spatial/route", response_model=RouteResponse, responses={422: {"model": ErrorResponse}})
def spatial_route(payload: RouteRequest, db: Session = Depends(get_db)) -> RouteResponse:
    try:
        return directions.route(db, payload)
    except (directions.OutsideRoads, isochrone.RoadsNotLoaded, directions.NoRoute) as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
