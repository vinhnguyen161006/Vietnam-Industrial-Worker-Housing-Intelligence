"""roads: OpenStreetMap street network of the focus province

Revision ID: 0008_roads
Revises: 0007_road_calibration
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0008_roads"
down_revision: str | None = "0007_road_calibration"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "roads",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("osm_id", sa.BigInteger(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("highway", sa.String(length=32), nullable=False),
        sa.Column("road_class", sa.String(length=16), nullable=False),
        sa.Column("commune_code", sa.String(length=5), nullable=True),
        sa.Column("length_m", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column(
            "geometry",
            geoalchemy2.types.Geometry(geometry_type="LINESTRING", srid=4326, dimension=2, from_text="ST_GeomFromEWKT", name="geometry", spatial_index=False),
            nullable=False,
        ),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_roads"),
        sa.CheckConstraint("road_class IN ('major', 'secondary', 'street', 'alley')", name="ck_roads_road_class"),
        sa.CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_roads_confidence_level"),
    )
    op.create_index("ix_roads_road_class", "roads", ["road_class"])
    op.create_index("ix_roads_commune_code", "roads", ["commune_code"])
    op.create_index("idx_roads_geometry", "roads", ["geometry"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("roads")
