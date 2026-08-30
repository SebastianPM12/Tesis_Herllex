"""add notification read index

Revision ID: 20260829_0002
Revises: 20260829_0001
Create Date: 2026-08-29 00:00:00
"""
from alembic import op


revision = "20260829_0002"
down_revision = "20260829_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(op.f("ix_notificaciones_leida"), "notificaciones", ["leida"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_notificaciones_leida"), table_name="notificaciones")
