"""companies: industry category, location type, tax code and verification columns

Revision ID: 0013_company_fields
Revises: 0012_categories
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013_company_fields"
down_revision: str | None = "0012_categories"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("companies", sa.Column("industry_code", sa.String(length=32), nullable=False, server_default="unknown"))
    op.add_column("companies", sa.Column("location_type", sa.String(length=16), nullable=False, server_default="unknown"))
    op.add_column("companies", sa.Column("tax_code", sa.String(length=32), nullable=True))
    op.add_column("companies", sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("companies", sa.Column("verified_by", sa.String(length=255), nullable=True))
    op.add_column("companies", sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE companies SET location_type = 'operating_site' WHERE origin = 'manual'")
    op.create_foreign_key(None, "companies", "industry_categories", ["industry_code"], ["code"], ondelete="RESTRICT")
    op.drop_constraint("ck_companies_origin", "companies", type_="check")
    op.create_check_constraint("ck_companies_origin", "companies", "origin IN ('manual', 'osm', 'admin')")
    op.create_check_constraint(
        "ck_companies_location_type", "companies", "location_type IN ('headquarters', 'operating_site', 'unknown')"
    )


def downgrade() -> None:
    op.drop_constraint("ck_companies_location_type", "companies", type_="check")
    op.drop_constraint("ck_companies_origin", "companies", type_="check")
    op.execute("DELETE FROM companies WHERE origin = 'admin'")
    op.create_check_constraint("ck_companies_origin", "companies", "origin IN ('manual', 'osm')")
    op.drop_constraint("companies_industry_code_fkey", "companies", type_="foreignkey")
    for column in ("edited_at", "verified_by", "verified_at", "tax_code", "location_type", "industry_code"):
        op.drop_column("companies", column)
