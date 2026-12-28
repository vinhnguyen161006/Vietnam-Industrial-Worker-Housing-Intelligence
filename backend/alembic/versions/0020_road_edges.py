"""road_edges: routable graph of the street network, split at shared junctions

Revision ID: 0020_road_edges
Revises: 0019_housing_stock
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0020_road_edges"
down_revision: str | None = "0019_housing_stock"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "road_edges",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source_node", sa.Integer(), nullable=False),
        sa.Column("target_node", sa.Integer(), nullable=False),
        sa.Column("length_m", sa.REAL(), nullable=False),
        sa.Column("road_class", sa.String(16), nullable=False),
        sa.Column("oneway", sa.Boolean(), nullable=False),
        sa.Column("motorbike", sa.Boolean(), nullable=False),
        sa.Column("walk", sa.Boolean(), nullable=False),
        sa.Column("geometry", geoalchemy2.types.Geometry(geometry_type="LINESTRING", srid=4326, spatial_index=False), nullable=False),
        sa.Column("source_id", sa.Integer(), sa.ForeignKey("data_sources.id", ondelete="RESTRICT"), nullable=False),
        sa.CheckConstraint("road_class IN ('national', 'provincial', 'inter_commune', 'local', 'alley')", name="ck_road_edges_road_class"),
        sa.CheckConstraint("length_m > 0", name="ck_road_edges_length"),
    )
    op.create_index("idx_road_edges_geometry", "road_edges", ["geometry"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("road_edges")
