"""Add append-only administrative audit records.

Revision ID: 20261201_0001
Revises: 20261026_0001
"""

from alembic import op
import sqlalchemy as sa


revision = "20261201_0001"
down_revision = "20261026_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "auditoria_administrativa",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("usuarios.id"), nullable=False),
        sa.Column("accion", sa.String(length=40), nullable=False),
        sa.Column("recurso", sa.String(length=40), nullable=False),
        sa.Column("recurso_id", sa.Integer(), nullable=False),
        sa.Column("antes", sa.JSON(), nullable=True),
        sa.Column("despues", sa.JSON(), nullable=True),
        sa.Column("fecha", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_auditoria_administrativa_actor_id", "auditoria_administrativa", ["actor_id"])
    op.create_index("ix_auditoria_administrativa_fecha", "auditoria_administrativa", ["fecha"])
    op.create_index("ix_auditoria_administrativa_recurso", "auditoria_administrativa", ["recurso", "recurso_id"])


def downgrade() -> None:
    # An empty table may be rolled back; never discard recorded evidence implicitly.
    count = op.get_bind().execute(sa.text("SELECT count(*) FROM auditoria_administrativa")).scalar_one()
    if count:
        raise RuntimeError("La auditoria contiene evidencia; no se elimina automaticamente.")
    op.drop_index("ix_auditoria_administrativa_recurso", table_name="auditoria_administrativa")
    op.drop_index("ix_auditoria_administrativa_fecha", table_name="auditoria_administrativa")
    op.drop_index("ix_auditoria_administrativa_actor_id", table_name="auditoria_administrativa")
    op.drop_table("auditoria_administrativa")
