"""initial schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "data_sources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source_name", sa.String(length=255), nullable=False),
        sa.Column("publisher", sa.String(length=255), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("data_description", sa.Text(), nullable=False),
        sa.Column("statistical_year", sa.Integer(), nullable=False),
        sa.Column("administrative_version", sa.String(length=32), nullable=False),
        sa.Column("license", sa.String(length=64), nullable=True),
        sa.Column("file_format", sa.String(length=32), nullable=False),
        sa.Column("collection_date", sa.Date(), nullable=False),
        sa.Column("data_status", sa.String(length=16), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.UniqueConstraint("source_name", "statistical_year", name="uq_data_sources_name_year"),
        sa.CheckConstraint("data_status IN ('official', 'derived', 'mock')", name="ck_data_sources_status"),
    )

    op.create_table(
        "provinces",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("province_name", sa.String(length=255), nullable=False),
        sa.Column("province_name_en", sa.String(length=255), nullable=False),
        sa.Column("unit_type", sa.String(length=16), nullable=False),
        sa.Column("administrative_version", sa.String(length=16), nullable=False),
        sa.Column(
            "geometry",
            geoalchemy2.types.Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("geometry_source_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["geometry_source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("province_code", name="uq_provinces_province_code"),
        sa.CheckConstraint("unit_type IN ('province', 'city')", name="ck_provinces_unit_type"),
    )
    op.create_index("idx_provinces_geometry", "provinces", ["geometry"], unique=False, postgresql_using="gist")

    op.create_table(
        "population_statistics",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("statistical_year", sa.Integer(), nullable=False),
        sa.Column("population", sa.BigInteger(), nullable=False),
        sa.Column("area_km2", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("population_density", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("province_code", "statistical_year", "source_id", name="uq_population_statistics_key"),
        sa.CheckConstraint("population > 0", name="ck_population_statistics_population_positive"),
        sa.CheckConstraint("area_km2 > 0", name="ck_population_statistics_area_positive"),
    )
    op.create_index(
        "ix_population_statistics_statistical_year", "population_statistics", ["statistical_year"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_population_statistics_statistical_year", table_name="population_statistics")
    op.drop_table("population_statistics")
    op.drop_index("idx_provinces_geometry", table_name="provinces", postgresql_using="gist")
    op.drop_table("provinces")
    op.drop_table("data_sources")
