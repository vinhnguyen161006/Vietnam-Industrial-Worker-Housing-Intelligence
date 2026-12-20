from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base

CATEGORIES = "'education', 'health', 'finance', 'food', 'shopping', 'accommodation', 'public', 'religion', 'transport', 'leisure'"


class Poi(Base):
    __tablename__ = "pois"
    __table_args__ = (
        UniqueConstraint("osm_type", "osm_id", name="uq_pois_osm"),
        CheckConstraint(f"category IN ({CATEGORIES})", name="ck_pois_category"),
        CheckConstraint("osm_type IN ('node', 'way', 'relation')", name="ck_pois_osm_type"),
        CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_pois_confidence_level"),
        Index("ix_pois_category", "category"),
        Index("ix_pois_commune_code", "commune_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    osm_type: Mapped[str] = mapped_column(String(8))
    osm_id: Mapped[int] = mapped_column(BigInteger)
    name: Mapped[str | None] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(16))
    subtype: Mapped[str] = mapped_column(String(64))
    commune_code: Mapped[str | None] = mapped_column(String(5))
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="POINT", srid=4326, spatial_index=True))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
    confidence_level: Mapped[str] = mapped_column(String(1))
