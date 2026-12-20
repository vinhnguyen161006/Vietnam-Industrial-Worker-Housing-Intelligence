"""pois: OpenStreetMap points of interest of the focus province

Revision ID: 0009_pois
Revises: 0008_roads
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0009_pois"
down_revision: str | None = "0008_roads"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CATEGORIES = "'education', 'health', 'finance', 'food', 'shopping', 'accommodation', 'public', 'religion', 'transport', 'leisure'"


def upgrade() -> None:
    op.create_table(
        "pois",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("osm_type", sa.String(length=8), nullable=False),
        sa.Column("osm_id", sa.BigInteger(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("category", sa.String(length=16), nullable=False),
        sa.Column("subtype", sa.String(length=64), nullable=False),
        sa.Column("commune_code", sa.String(length=5), nullable=True),
        sa.Column(
            "geometry",
            geoalchemy2.types.Geometry(geometry_type="POINT", srid=4326, dimension=2, from_text="ST_GeomFromEWKT", name="geometry", spatial_index=False),
            nullable=False,
        ),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_pois"),
        sa.UniqueConstraint("osm_type", "osm_id", name="uq_pois_osm"),
        sa.CheckConstraint(f"category IN ({CATEGORIES})", name="ck_pois_category"),
        sa.CheckConstraint("osm_type IN ('node', 'way', 'relation')", name="ck_pois_osm_type"),
        sa.CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_pois_confidence_level"),
    )
    op.create_index("ix_pois_category", "pois", ["category"])
    op.create_index("ix_pois_commune_code", "pois", ["commune_code"])
    op.create_index("idx_pois_geometry", "pois", ["geometry"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("pois")
