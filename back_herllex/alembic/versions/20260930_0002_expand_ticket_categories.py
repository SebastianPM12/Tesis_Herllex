"""expand ticket categories

Revision ID: 20260930_0002
Revises: 20260930_0001
Create Date: 2026-09-30 03:00:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260930_0002"
down_revision = "20260930_0001"
branch_labels = None
depends_on = None


CATEGORIES = (
    ("SEGURIDAD", "Incidente o consulta relacionada con seguridad."),
    ("RENDIMIENTO", "Problema de velocidad, capacidad o rendimiento."),
    ("DOCUMENTACION", "Solicitud o correccion de documentacion."),
)
PRESERVED_TABLES = (
    "tickets",
    "ticket_historial",
    "notificaciones",
    "usuarios",
    "clientes",
    "sistemas",
    "cliente_sistemas",
    "ticket_adjuntos",
)


def _counts(bind) -> dict[str, int]:
    return {
        table_name: bind.scalar(sa.text(f"SELECT COUNT(*) FROM {table_name}"))
        for table_name in PRESERVED_TABLES
    }


def upgrade() -> None:
    bind = op.get_bind()
    counts_before = _counts(bind)
    categories = sa.table(
        "categorias",
        sa.column("nombre", sa.String()),
        sa.column("descripcion", sa.String()),
        sa.column("activo", sa.Boolean()),
    )

    for name, description in CATEGORIES:
        exists = bind.scalar(
            sa.select(sa.literal(1)).select_from(categories).where(categories.c.nombre == name)
        )
        if exists is None:
            bind.execute(
                sa.insert(categories).values(
                    nombre=name,
                    descripcion=description,
                    activo=True,
                )
            )

    if _counts(bind) != counts_before:
        raise RuntimeError("La migracion de categorias altero datos operativos.")


def downgrade() -> None:
    # Catalog values are intentionally preserved because tickets may reference them.
    pass
