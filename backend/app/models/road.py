from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Road(Base):
    __tablename__ = "roads"
    __table_args__ = (
        CheckConstraint("road_class IN ('national', 'provincial', 'inter_commune', 'local', 'alley')", name="ck_roads_road_class"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_roads_confidence_level"),
        Index("ix_roads_road_class", "road_class"),
        Index("ix_roads_commune_code", "commune_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    osm_id: Mapped[int] = mapped_column(BigInteger)
    name: Mapped[str | None] = mapped_column(String(255))
    highway: Mapped[str] = mapped_column(String(32))
    road_class: Mapped[str] = mapped_column(String(16))
    ref: Mapped[str | None] = mapped_column(String(64))
    commune_code: Mapped[str | None] = mapped_column(String(5))
    length_m: Mapped[float | None] = mapped_column(Numeric(12, 2))
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="LINESTRING", srid=4326, spatial_index=True))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
