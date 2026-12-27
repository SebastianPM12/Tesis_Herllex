"""add user password change flag

Revision ID: 20260901_0001
Revises: 43105f227b21
Create Date: 2026-09-01 00:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = "20260901_0001"
down_revision = "43105f227b21"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "usuarios",
        sa.Column(
            "debe_cambiar_password",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.alter_column("usuarios", "debe_cambiar_password", server_default=None)


def downgrade() -> None:
    op.drop_column("usuarios", "debe_cambiar_password")