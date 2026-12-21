"""wemap_pois: WeMap search results kept apart from OpenStreetMap points of interest for comparison

Revision ID: 0015_wemap_pois
Revises: 0014_road_classes
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

from app.taxonomy import POI_GROUP_CODES

revision: str = "0015_wemap_pois"
down_revision: str | None = "0014_road_classes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CATEGORIES = ", ".join(f"'{code}'" for code in POI_GROUP_CODES)


def upgrade() -> None:
    op.create_table(
        "wemap_pois",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("wemap_id", sa.String(length=128), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("label", sa.String(length=255), nullable=True),
        sa.Column("category", sa.String(length=24), nullable=False),
        sa.Column("keyword", sa.String(length=64), nullable=False),
        sa.Column(
            "geometry",
            geoalchemy2.types.Geometry(geometry_type="POINT", srid=4326, dimension=2, from_text="ST_GeomFromEWKT", name="geometry", spatial_index=False),
            nullable=False,
        ),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_wemap_pois"),
        sa.UniqueConstraint("wemap_id", name="uq_wemap_pois_wemap_id"),
        sa.CheckConstraint(f"category IN ({CATEGORIES})", name="ck_wemap_pois_category"),
        sa.CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_wemap_pois_confidence_level"),
    )
    op.create_index("ix_wemap_pois_category", "wemap_pois", ["category"])
    op.create_index("idx_wemap_pois_geometry", "wemap_pois", ["geometry"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("wemap_pois")
