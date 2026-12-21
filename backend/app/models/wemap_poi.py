from geoalchemy2 import Geometry
from sqlalchemy import CheckConstraint, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base
from app.taxonomy import POI_GROUP_CODES


class WemapPoi(Base):
    __tablename__ = "wemap_pois"
    __table_args__ = (
        UniqueConstraint("wemap_id", name="uq_wemap_pois_wemap_id"),
        CheckConstraint(
            "category IN (" + ", ".join(f"'{code}'" for code in POI_GROUP_CODES) + ")",
            name="ck_wemap_pois_category",
        ),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_wemap_pois_confidence_level"),
        Index("ix_wemap_pois_category", "category"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    wemap_id: Mapped[str] = mapped_column(String(128))
    name: Mapped[str | None] = mapped_column(String(255))
    label: Mapped[str | None] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(24))
    keyword: Mapped[str] = mapped_column(String(64))
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="POINT", srid=4326, spatial_index=True))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
