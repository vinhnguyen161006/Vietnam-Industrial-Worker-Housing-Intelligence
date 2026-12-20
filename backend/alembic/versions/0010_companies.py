"""companies: companies of the focus province with coordinates

Revision ID: 0010_companies
Revises: 0009_pois
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0010_companies"
down_revision: str | None = "0009_pois"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "companies",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("industry", sa.String(length=255), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("park_code", sa.String(length=32), nullable=True),
        sa.Column("commune_code", sa.String(length=5), nullable=True),
        sa.Column("origin", sa.String(length=8), nullable=False),
        sa.Column("osm_type", sa.String(length=8), nullable=True),
        sa.Column("osm_id", sa.BigInteger(), nullable=True),
        sa.Column("location_precision", sa.String(length=8), nullable=False),
        sa.Column(
            "geometry",
            geoalchemy2.types.Geometry(geometry_type="POINT", srid=4326, dimension=2, from_text="ST_GeomFromEWKT", name="geometry", spatial_index=False),
            nullable=False,
        ),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("access_date", sa.Date(), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_companies"),
        sa.CheckConstraint("origin IN ('manual', 'osm')", name="ck_companies_origin"),
        sa.CheckConstraint("location_precision IN ('exact', 'address', 'park')", name="ck_companies_location_precision"),
        sa.CheckConstraint("confidence_level IN ('A', 'B', 'C', 'D')", name="ck_companies_confidence_level"),
    )
    op.create_index("ix_companies_park_code", "companies", ["park_code"])
    op.create_index("ix_companies_commune_code", "companies", ["commune_code"])
    op.create_index("idx_companies_geometry", "companies", ["geometry"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("companies")
