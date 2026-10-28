"""Record each supervisor review with an immutable decision snapshot.

Revision ID: 20261026_0001
Revises: 20261020_0001
"""

from alembic import op
import sqlalchemy as sa


revision = "20261026_0001"
down_revision = "20261020_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ticket_ml_revisiones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ticket_id", sa.Integer(), sa.ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("supervisor_id", sa.Integer(), sa.ForeignKey("usuarios.id"), nullable=False),
        sa.Column("supervisor_nombre", sa.String(length=201), nullable=False),
        sa.Column("resultado", sa.String(length=10), nullable=False),
        sa.Column("categoria_anterior_id", sa.Integer(), sa.ForeignKey("categorias.id")),
        sa.Column("categoria_anterior_nombre", sa.String(length=100)),
        sa.Column("categoria_final_id", sa.Integer(), sa.ForeignKey("categorias.id"), nullable=False),
        sa.Column("categoria_final_nombre", sa.String(length=100), nullable=False),
        sa.Column("prioridad_anterior_id", sa.Integer(), sa.ForeignKey("prioridades.id")),
        sa.Column("prioridad_anterior_nombre", sa.String(length=50)),
        sa.Column("prioridad_final_id", sa.Integer(), sa.ForeignKey("prioridades.id"), nullable=False),
        sa.Column("prioridad_final_nombre", sa.String(length=50), nullable=False),
        sa.Column("tecnico_anterior_id", sa.Integer(), sa.ForeignKey("usuarios.id")),
        sa.Column("tecnico_anterior_nombre", sa.String(length=201)),
        sa.Column("tecnico_final_id", sa.Integer(), sa.ForeignKey("usuarios.id"), nullable=False),
        sa.Column("tecnico_final_nombre", sa.String(length=201), nullable=False),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.CheckConstraint("resultado IN ('VALIDADO', 'CORREGIDO')", name="ck_ticket_ml_revisiones_resultado"),
    )
    op.create_index("ix_ticket_ml_revisiones_ticket_fecha", "ticket_ml_revisiones", ["ticket_id", "fecha", "id"])


def downgrade() -> None:
    op.drop_index("ix_ticket_ml_revisiones_ticket_fecha", table_name="ticket_ml_revisiones")
    op.drop_table("ticket_ml_revisiones")
