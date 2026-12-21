from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.api.v1.auth import require_admin
from app.database.session import get_db
from app.schemas.auth import AuthUser
from app.schemas.common import ErrorResponse
from app.schemas.platform import (
    BufferRequest,
    BufferResponse,
    DatasetId,
    DatasetItem,
    DatasetQuality,
    DensityRequest,
    DensityResponse,
    HistoryItem,
    ImportReport,
    LayerInfo,
    MarketGapRequest,
    MarketGapResponse,
    RoadDetail,
    SearchResponse,
    SearchType,
)
from app.services import dataset_service, import_service, road_service, search_service, spatial_service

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


@router.post("/datasets/import", response_model=ImportReport, responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 413: {"model": ErrorResponse}, 422: {"model": ErrorResponse}})
async def import_dataset(
    request: Request,
    dataset: Annotated[Literal["pois", "companies", "population"], Query()],
    file_name: Annotated[str, Query(min_length=1, max_length=255, pattern=r"^[^/\\]+$")],
    mode: Annotated[Literal["preview", "commit"], Query()] = "preview",
    user: AuthUser = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ImportReport:
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > import_service.MAX_BYTES:
        raise HTTPException(status_code=413, detail="The file is larger than 20 MB")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > import_service.MAX_BYTES:
            raise HTTPException(status_code=413, detail="The file is larger than 20 MB")
    try:
        return import_service.run_import(db, dataset, mode, file_name, bytes(body), user.email)
    except import_service.UploadError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
