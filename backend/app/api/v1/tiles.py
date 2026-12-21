from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Response
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.tile_service import road_tile

router = APIRouter(prefix="/tiles", tags=["tiles"])


@router.get("/roads/{z}/{x}/{y}.pbf")
def read_road_tile(
    z: Annotated[int, Path(ge=0, le=22)],
    x: Annotated[int, Path(ge=0)],
    y: Annotated[int, Path(ge=0)],
    db: Session = Depends(get_db),
) -> Response:
    if x >= 2**z or y >= 2**z:
        raise HTTPException(status_code=422, detail="Tile coordinates outside the grid for this zoom")
    body = road_tile(db, z, x, y)
    if not body:
        return Response(status_code=204, headers={"Cache-Control": "public, max-age=86400"})
    return Response(content=body, media_type="application/x-protobuf", headers={"Cache-Control": "public, max-age=86400"})
