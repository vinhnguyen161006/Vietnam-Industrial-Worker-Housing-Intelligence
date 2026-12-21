"""restore the worker housing extension tables

Revision ID: 0016_housing_extension
Revises: 0015_wemap_pois
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0016_housing_extension"
down_revision: str | None = "0015_wemap_pois"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LEVELS = "('A', 'B', 'C', 'D')"


def upgrade() -> None:
    op.create_table(
        "housing_projects",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("project_code", sa.String(length=32), nullable=False),
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("commune_code", sa.String(length=5), nullable=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("units", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("rent_vnd_month", sa.BigInteger(), nullable=True),
        sa.Column("location", geoalchemy2.types.Geometry(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["commune_code"], ["communes.commune_code"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("project_code", name="uq_housing_projects_project_code"),
        sa.CheckConstraint("status IN ('planned', 'under_construction', 'operating')", name="ck_housing_projects_status"),
        sa.CheckConstraint("units > 0", name="ck_housing_projects_units_positive"),
        sa.CheckConstraint("rent_vnd_month IS NULL OR rent_vnd_month > 0", name="ck_housing_projects_rent_positive"),
        sa.CheckConstraint(f"confidence_level IN {LEVELS}", name="ck_housing_projects_confidence_level"),
    )
    op.create_index("idx_housing_projects_location", "housing_projects", ["location"], unique=False, postgresql_using="gist")
    op.create_index("ix_housing_projects_province_code", "housing_projects", ["province_code"], unique=False)
    op.create_index("ix_housing_projects_commune_code", "housing_projects", ["commune_code"], unique=False)
    op.create_table(
        "rental_prices",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("unit_type", sa.String(length=32), nullable=False),
        sa.Column("min_vnd", sa.BigInteger(), nullable=False),
        sa.Column("max_vnd", sa.BigInteger(), nullable=False),
        sa.Column("effective_date", sa.Date(), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("province_code", "unit_type", "effective_date", "source_id", name="uq_rental_prices_key"),
        sa.CheckConstraint("min_vnd > 0 AND max_vnd >= min_vnd", name="ck_rental_prices_range"),
        sa.CheckConstraint(f"confidence_level IN {LEVELS}", name="ck_rental_prices_confidence_level"),
    )
    op.create_index("ix_rental_prices_province_code", "rental_prices", ["province_code"], unique=False)
    op.create_table(
        "province_workers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("workers", sa.BigInteger(), nullable=False),
        sa.Column("out_of_province_share", sa.Numeric(precision=5, scale=4), nullable=True),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("province_code", "year", "source_id", name="uq_province_workers_key"),
        sa.CheckConstraint("workers > 0", name="ck_province_workers_positive"),
        sa.CheckConstraint(
            "out_of_province_share IS NULL OR (out_of_province_share >= 0 AND out_of_province_share <= 1)",
            name="ck_province_workers_share",
        ),
        sa.CheckConstraint(f"confidence_level IN {LEVELS}", name="ck_province_workers_confidence_level"),
    )
    op.create_index("ix_province_workers_province_code", "province_workers", ["province_code"], unique=False)
    op.create_table(
        "road_calibration",
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("k_median", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("k_p25", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("k_p75", sa.Numeric(precision=6, scale=3), nullable=False),
        sa.Column("sample_size", sa.Integer(), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("province_code", name="pk_road_calibration"),
        sa.CheckConstraint("k_median >= 1 AND k_median <= 3", name="ck_road_calibration_k_median"),
        sa.CheckConstraint("k_p25 >= 1 AND k_p25 <= 3 AND k_p75 >= 1 AND k_p75 <= 3", name="ck_road_calibration_k_range"),
        sa.CheckConstraint("sample_size > 0", name="ck_road_calibration_sample_size"),
        sa.CheckConstraint(f"confidence_level IN {LEVELS}", name="ck_road_calibration_confidence_level"),
    )
    op.create_table(
        "commune_access",
        sa.Column("commune_code", sa.String(length=5), nullable=False),
        sa.Column("park_code", sa.String(length=32), nullable=False),
        sa.Column("metres", sa.Numeric(precision=12, scale=1), nullable=False),
        sa.ForeignKeyConstraint(["commune_code"], ["communes.commune_code"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["park_code"], ["industrial_parks.park_code"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("commune_code", "park_code", name="pk_commune_access"),
        sa.CheckConstraint("metres >= 0", name="ck_commune_access_metres"),
    )
    op.create_index("ix_commune_access_park_code", "commune_access", ["park_code"])


def downgrade() -> None:
    op.drop_table("commune_access")
    op.drop_table("road_calibration")
    op.drop_table("province_workers")
    op.drop_table("rental_prices")
    op.drop_table("housing_projects")
