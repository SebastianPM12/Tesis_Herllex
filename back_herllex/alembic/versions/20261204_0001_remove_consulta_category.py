"""Remove the retired CONSULTA category without touching historical ticket data.

Revision ID: 20261204_0001
Revises: 20261201_0001
"""

from alembic import op
import sqlalchemy as sa


revision = "20261204_0001"
down_revision = "20261201_0001"
branch_labels = None
depends_on = None


REFERENCES = (
    ("tickets", "categoria_predicha_id"),
    ("tickets", "categoria_final_id"),
    ("ticket_ml_revisiones", "categoria_anterior_id"),
    ("ticket_ml_revisiones", "categoria_final_id"),
)


def upgrade() -> None:
    bind = op.get_bind()
    category_id = bind.scalar(sa.text("SELECT id FROM categorias WHERE nombre = 'CONSULTA'"))
    if category_id is None:
        return

    for table, column in REFERENCES:
        count = bind.scalar(
            sa.text(f"SELECT count(*) FROM {table} WHERE {column} = :category_id"),
            {"category_id": category_id},
        )
        if count:
            raise RuntimeError(
                "CONSULTA tiene referencias historicas; se conserva para evitar perder trazabilidad."
            )

    bind.execute(sa.text("DELETE FROM categorias WHERE id = :category_id"), {"category_id": category_id})


def downgrade() -> None:
    bind = op.get_bind()
    exists = bind.scalar(sa.text("SELECT id FROM categorias WHERE nombre = 'CONSULTA'"))
    if exists is None:
        bind.execute(sa.text(
            "INSERT INTO categorias (nombre, descripcion, activo) "
            "VALUES ('CONSULTA', 'Pregunta funcional o tecnica.', true)"
        ))
