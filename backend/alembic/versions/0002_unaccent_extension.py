"""enable unaccent extension for accent-insensitive search

Revision ID: 0002_unaccent_extension
Revises: 0001_initial_schema
Create Date: 2026-12-13
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002_unaccent_extension"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS unaccent")
