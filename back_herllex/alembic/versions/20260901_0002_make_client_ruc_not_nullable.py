"""make client ruc not nullable

Revision ID: 20260901_0002
Revises: 20260901_0001
Create Date: 2026-09-01 00:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = "20260901_0002"
down_revision = "20260901_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "clientes",
        "ruc",
        existing_type=sa.String(length=20),
        nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "clientes",
        "ruc",
        existing_type=sa.String(length=20),
        nullable=True,
    )
