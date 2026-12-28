"""grid_cells: 250 m population grid of the pilot communes

Revision ID: 0021_grid_cells
Revises: 0020_road_edges
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0021_grid_cells"
down_revision: str | None = "0020_road_edges"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "grid_cells",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("commune_code", sa.String(5), sa.ForeignKey("communes.commune_code", ondelete="CASCADE"), nullable=False),
        sa.Column("population", sa.Numeric(10, 2), nullable=False),
        sa.Column("geometry", geoalchemy2.types.Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False), nullable=False),
        sa.Column("source_id", sa.Integer(), sa.ForeignKey("data_sources.id", ondelete="RESTRICT"), nullable=False),
        sa.CheckConstraint("population >= 0", name="ck_grid_cells_population"),
    )
    op.create_index("ix_grid_cells_commune_code", "grid_cells", ["commune_code"])
    op.create_index("idx_grid_cells_geometry", "grid_cells", ["geometry"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("grid_cells")
