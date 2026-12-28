from geoalchemy2 import Geometry
from sqlalchemy import CheckConstraint, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import REAL
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class RoadEdge(Base):
    __tablename__ = "road_edges"
    __table_args__ = (
        CheckConstraint("road_class IN ('national', 'provincial', 'inter_commune', 'local', 'alley')", name="ck_road_edges_road_class"),
        CheckConstraint("length_m > 0", name="ck_road_edges_length"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    source_node: Mapped[int]
    target_node: Mapped[int]
    length_m: Mapped[float] = mapped_column(REAL)
    road_class: Mapped[str] = mapped_column(String(16))
    oneway: Mapped[bool]
    motorbike: Mapped[bool]
    walk: Mapped[bool]
    name: Mapped[str | None] = mapped_column(Text)
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="LINESTRING", srid=4326, spatial_index=True))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
