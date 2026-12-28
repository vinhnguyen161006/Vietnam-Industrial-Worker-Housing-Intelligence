from geoalchemy2 import Geometry
from sqlalchemy import CheckConstraint, ForeignKey, Index, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class GridCell(Base):
    __tablename__ = "grid_cells"
    __table_args__ = (
        CheckConstraint("population >= 0", name="ck_grid_cells_population"),
        Index("ix_grid_cells_commune_code", "commune_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    commune_code: Mapped[str] = mapped_column(String(5), ForeignKey("communes.commune_code", ondelete="CASCADE"))
    population: Mapped[float] = mapped_column(Numeric(10, 2))
    geometry: Mapped[str] = mapped_column(Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=True))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"))
