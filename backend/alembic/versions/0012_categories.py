"""poi and industry categories; points of interest keyed to the new groups

Revision ID: 0012_categories
Revises: 0011_drop_housing
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0012_categories"
down_revision: str | None = "0011_drop_housing"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CATEGORY_MAP = (
    ("health", "healthcare"),
    ("finance", "financial"),
    ("shopping", "commercial"),
    ("transport", "transportation"),
    ("public", "public_services"),
    ("leisure", "public_services"),
)


def upgrade() -> None:
    poi_categories = op.create_table(
        "poi_categories",
        sa.Column("code", sa.String(length=24), primary_key=True),
        sa.Column("name_vi", sa.String(length=64), nullable=False),
        sa.Column("group_order", sa.Integer(), nullable=False),
        sa.Column("color", sa.String(length=7), nullable=False),
    )
    industry_categories = op.create_table(
        "industry_categories",
        sa.Column("code", sa.String(length=32), primary_key=True),
        sa.Column("name_vi", sa.String(length=64), nullable=False),
        sa.Column("group_order", sa.Integer(), nullable=False),
        sa.Column("keywords", postgresql.ARRAY(sa.Text()), nullable=True),
    )
    op.bulk_insert(
        poi_categories,
        [
            {"code": "commercial", "name_vi": "Thương mại", "group_order": 0, "color": "#ea580c"},
            {"code": "healthcare", "name_vi": "Y tế", "group_order": 1, "color": "#dc2626"},
            {"code": "education", "name_vi": "Giáo dục", "group_order": 2, "color": "#7c3aed"},
            {"code": "transportation", "name_vi": "Giao thông", "group_order": 3, "color": "#2563eb"},
            {"code": "financial", "name_vi": "Tài chính", "group_order": 4, "color": "#0d9488"},
            {"code": "food", "name_vi": "Ăn uống", "group_order": 5, "color": "#d97706"},
            {"code": "accommodation", "name_vi": "Lưu trú", "group_order": 6, "color": "#c026d3"},
            {"code": "public_services", "name_vi": "Dịch vụ công", "group_order": 7, "color": "#16a34a"},
            {"code": "religion", "name_vi": "Tôn giáo", "group_order": 8, "color": "#a16207"},
            {"code": "industrial", "name_vi": "Công nghiệp", "group_order": 9, "color": "#57534e"}
        ],
    )
    op.bulk_insert(
        industry_categories,
        [
            {"code": "manufacturing", "name_vi": "Sản xuất, chế biến", "group_order": 0},
            {"code": "logistics", "name_vi": "Kho vận, vận tải", "group_order": 1},
            {"code": "retail", "name_vi": "Bán lẻ, thương mại", "group_order": 2},
            {"code": "construction", "name_vi": "Xây dựng", "group_order": 3},
            {"code": "real_estate", "name_vi": "Bất động sản", "group_order": 4},
            {"code": "food_beverage", "name_vi": "Thực phẩm, đồ uống", "group_order": 5},
            {"code": "it", "name_vi": "Công nghệ thông tin", "group_order": 6},
            {"code": "industrial_infrastructure", "name_vi": "Hạ tầng khu công nghiệp", "group_order": 7},
            {"code": "other_services", "name_vi": "Dịch vụ khác", "group_order": 8},
            {"code": "unknown", "name_vi": "Chưa phân loại", "group_order": 9}
        ],
    )
    op.drop_constraint("ck_pois_category", "pois", type_="check")
    for old, new in CATEGORY_MAP:
        op.execute(sa.text("UPDATE pois SET category = :new WHERE category = :old").bindparams(new=new, old=old))
    op.alter_column("pois", "category", type_=sa.String(length=24), existing_nullable=False)
    op.alter_column("pois", "osm_type", existing_type=sa.String(length=8), nullable=True)
    op.alter_column("pois", "osm_id", existing_type=sa.BigInteger(), nullable=True)
    op.add_column("pois", sa.Column("park_code", sa.String(length=32), nullable=True))
    op.add_column("pois", sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("pois", sa.Column("verified_by", sa.String(length=255), nullable=True))
    op.add_column("pois", sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(None, "pois", "poi_categories", ["category"], ["code"], ondelete="RESTRICT")
    op.create_foreign_key(None, "pois", "industrial_parks", ["park_code"], ["park_code"], ondelete="SET NULL")


def downgrade() -> None:
    op.execute("DELETE FROM pois WHERE osm_id IS NULL")
    op.drop_constraint("pois_park_code_fkey", "pois", type_="foreignkey")
    op.drop_constraint("pois_category_fkey", "pois", type_="foreignkey")
    for column in ("edited_at", "verified_by", "verified_at", "park_code"):
        op.drop_column("pois", column)
    op.alter_column("pois", "osm_id", existing_type=sa.BigInteger(), nullable=False)
    op.alter_column("pois", "osm_type", existing_type=sa.String(length=8), nullable=False)
    for old, new in (("healthcare", "health"), ("financial", "finance"), ("commercial", "shopping"), ("transportation", "transport"), ("public_services", "public"), ("industrial", "public"), ("accommodation", "accommodation")):
        op.execute(sa.text("UPDATE pois SET category = :old WHERE category = :new").bindparams(new=old, old=new))
    op.alter_column("pois", "category", type_=sa.String(length=16), existing_nullable=False)
    op.create_check_constraint(
        "ck_pois_category",
        "pois",
        "category IN ('education', 'health', 'finance', 'food', 'shopping', 'accommodation', 'public', 'religion', 'transport', 'leisure')",
    )
    op.drop_table("industry_categories")
    op.drop_table("poi_categories")
