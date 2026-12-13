"""communes, administrative history, data quality and confidence levels

Revision ID: 0003_communes
Revises: 0002_unaccent_extension
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0003_communes"
down_revision: str | None = "0002_unaccent_extension"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("data_sources", sa.Column("confidence_level", sa.String(length=1), nullable=True))
    op.create_check_constraint(
        "ck_data_sources_confidence_level",
        "data_sources",
        "confidence_level IS NULL OR confidence_level IN ('A', 'B', 'C', 'D')",
    )
    op.execute("UPDATE data_sources SET confidence_level = 'A' WHERE source_name LIKE 'Vietnam province boundaries%'")
    op.execute("UPDATE data_sources SET confidence_level = 'B' WHERE source_name LIKE 'General Statistics Office%'")

    op.create_table(
        "communes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("commune_code", sa.String(length=5), nullable=False),
        sa.Column("province_code", sa.String(length=2), nullable=False),
        sa.Column("commune_name", sa.String(length=255), nullable=False),
        sa.Column("commune_name_en", sa.String(length=255), nullable=False),
        sa.Column("unit_type", sa.String(length=16), nullable=False),
        sa.Column("administrative_version", sa.String(length=16), nullable=False),
        sa.Column(
            "geometry",
            geoalchemy2.types.Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("gis_area_km2", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("population", sa.BigInteger(), nullable=True),
        sa.Column("population_year", sa.Integer(), nullable=True),
        sa.Column("population_source_id", sa.Integer(), nullable=True),
        sa.Column("geometry_source_id", sa.Integer(), nullable=False),
        sa.Column("confidence_level", sa.String(length=1), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["province_code"], ["provinces.province_code"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["population_source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["geometry_source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("commune_code", name="uq_communes_commune_code"),
        sa.CheckConstraint("unit_type IN ('commune', 'ward', 'special_zone')", name="ck_communes_unit_type"),
        sa.CheckConstraint(
            "confidence_level IS NULL OR confidence_level IN ('A', 'B', 'C', 'D')",
            name="ck_communes_confidence_level",
        ),
        sa.CheckConstraint("population IS NULL OR population > 0", name="ck_communes_population_positive"),
    )
    op.create_index("idx_communes_geometry", "communes", ["geometry"], unique=False, postgresql_using="gist")
    op.create_index("ix_communes_province_code", "communes", ["province_code"], unique=False)

    op.create_table(
        "administrative_history",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("level", sa.String(length=16), nullable=False),
        sa.Column("code", sa.String(length=5), nullable=False),
        sa.Column("from_version", sa.String(length=16), nullable=False),
        sa.Column("to_version", sa.String(length=16), nullable=False),
        sa.Column("change_type", sa.String(length=32), nullable=False),
        sa.Column("old_value", sa.String(length=255), nullable=True),
        sa.Column("new_value", sa.String(length=255), nullable=True),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["source_id"], ["data_sources.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("level", "code", "from_version", "to_version", name="uq_administrative_history_change"),
        sa.CheckConstraint("level IN ('province', 'commune')", name="ck_administrative_history_level"),
    )

    op.create_table(
        "data_quality",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("check_name", sa.String(length=64), nullable=False),
        sa.Column("scope", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=8), nullable=False),
        sa.Column("observed", sa.Numeric(precision=16, scale=4), nullable=True),
        sa.Column("expected", sa.Numeric(precision=16, scale=4), nullable=True),
        sa.Column("threshold", sa.Numeric(precision=8, scale=4), nullable=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("run_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("check_name", "scope", name="uq_data_quality_check_scope"),
        sa.CheckConstraint("status IN ('pass', 'warn', 'fail')", name="ck_data_quality_status"),
    )


def downgrade() -> None:
    op.drop_table("data_quality")
    op.drop_table("administrative_history")
    op.drop_index("ix_communes_province_code", table_name="communes")
    op.drop_index("idx_communes_geometry", table_name="communes", postgresql_using="gist")
    op.drop_table("communes")
    op.drop_constraint("ck_data_sources_confidence_level", "data_sources", type_="check")
    op.drop_column("data_sources", "confidence_level")
