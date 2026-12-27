"""initial schema

Revision ID: 20260829_0001
Revises:
Create Date: 2026-08-29 00:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = "20260829_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "roles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=50), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nombre"),
    )
    op.create_index(op.f("ix_roles_id"), "roles", ["id"], unique=False)
    op.create_index(op.f("ix_roles_nombre"), "roles", ["nombre"], unique=False)

    op.create_table(
        "clientes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("razon_social", sa.String(length=160), nullable=False),
        sa.Column("ruc", sa.String(length=20), nullable=False),
        sa.Column("correo", sa.String(length=160), nullable=True),
        sa.Column("telefono", sa.String(length=40), nullable=True),
        sa.Column("direccion", sa.String(length=255), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False),
        sa.Column("fecha_creacion", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("ruc"),
    )
    op.create_index(op.f("ix_clientes_id"), "clientes", ["id"], unique=False)
    op.create_index(op.f("ix_clientes_razon_social"), "clientes", ["razon_social"], unique=False)
    op.create_index(op.f("ix_clientes_ruc"), "clientes", ["ruc"], unique=False)

    op.create_table(
        "categorias",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=80), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nombre"),
    )
    op.create_index(op.f("ix_categorias_id"), "categorias", ["id"], unique=False)
    op.create_index(op.f("ix_categorias_nombre"), "categorias", ["nombre"], unique=False)

    op.create_table(
        "prioridades",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=40), nullable=False),
        sa.Column("nivel", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nombre"),
    )
    op.create_index(op.f("ix_prioridades_id"), "prioridades", ["id"], unique=False)
    op.create_index(op.f("ix_prioridades_nombre"), "prioridades", ["nombre"], unique=False)
    op.create_index(op.f("ix_prioridades_nivel"), "prioridades", ["nivel"], unique=False)

    op.create_table(
        "estados_ticket",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=40), nullable=False),
        sa.Column("orden", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nombre"),
    )
    op.create_index(op.f("ix_estados_ticket_id"), "estados_ticket", ["id"], unique=False)
    op.create_index(op.f("ix_estados_ticket_nombre"), "estados_ticket", ["nombre"], unique=False)
    op.create_index(op.f("ix_estados_ticket_orden"), "estados_ticket", ["orden"], unique=False)

    op.create_table(
        "usuarios",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("cliente_id", sa.Integer(), nullable=True),
        sa.Column("rol_id", sa.Integer(), nullable=False),
        sa.Column("nombres", sa.String(length=100), nullable=False),
        sa.Column("apellidos", sa.String(length=120), nullable=False),
        sa.Column("correo", sa.String(length=160), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("telefono", sa.String(length=40), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False),
        sa.Column("fecha_creacion", sa.DateTime(), nullable=False),
        sa.Column("fecha_actualizacion", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["cliente_id"], ["clientes.id"]),
        sa.ForeignKeyConstraint(["rol_id"], ["roles.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("correo"),
    )
    op.create_index(op.f("ix_usuarios_cliente_id"), "usuarios", ["cliente_id"], unique=False)
    op.create_index(op.f("ix_usuarios_correo"), "usuarios", ["correo"], unique=False)
    op.create_index(op.f("ix_usuarios_id"), "usuarios", ["id"], unique=False)
    op.create_index(op.f("ix_usuarios_rol_id"), "usuarios", ["rol_id"], unique=False)

    op.create_table(
        "sistemas",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("cliente_id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=140), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False),
        sa.Column("fecha_creacion", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["cliente_id"], ["clientes.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_sistemas_cliente_id"), "sistemas", ["cliente_id"], unique=False)
    op.create_index(op.f("ix_sistemas_id"), "sistemas", ["id"], unique=False)
    op.create_index(op.f("ix_sistemas_nombre"), "sistemas", ["nombre"], unique=False)

    op.create_table(
        "modulos",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sistema_id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=120), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["sistema_id"], ["sistemas.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_modulos_id"), "modulos", ["id"], unique=False)
    op.create_index(op.f("ix_modulos_nombre"), "modulos", ["nombre"], unique=False)
    op.create_index(op.f("ix_modulos_sistema_id"), "modulos", ["sistema_id"], unique=False)

    op.create_table(
        "tickets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("codigo", sa.String(length=24), nullable=False),
        sa.Column("cliente_id", sa.Integer(), nullable=False),
        sa.Column("usuario_creador_id", sa.Integer(), nullable=False),
        sa.Column("sistema_id", sa.Integer(), nullable=False),
        sa.Column("modulo_id", sa.Integer(), nullable=False),
        sa.Column("titulo", sa.String(length=180), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=False),
        sa.Column("categoria_predicha_id", sa.Integer(), nullable=True),
        sa.Column("categoria_final_id", sa.Integer(), nullable=True),
        sa.Column("confianza_clasificacion", sa.Float(), nullable=True),
        sa.Column("prioridad_sugerida_id", sa.Integer(), nullable=True),
        sa.Column("prioridad_final_id", sa.Integer(), nullable=True),
        sa.Column("area_sugerida", sa.String(length=120), nullable=True),
        sa.Column("tecnico_asignado_id", sa.Integer(), nullable=True),
        sa.Column("estado_id", sa.Integer(), nullable=False),
        sa.Column("solucion", sa.Text(), nullable=True),
        sa.Column("fecha_creacion", sa.DateTime(), nullable=False),
        sa.Column("fecha_clasificacion", sa.DateTime(), nullable=True),
        sa.Column("fecha_asignacion", sa.DateTime(), nullable=True),
        sa.Column("fecha_primera_respuesta", sa.DateTime(), nullable=True),
        sa.Column("fecha_resolucion", sa.DateTime(), nullable=True),
        sa.Column("fecha_cierre", sa.DateTime(), nullable=True),
        sa.Column("fecha_actualizacion", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["categoria_final_id"], ["categorias.id"]),
        sa.ForeignKeyConstraint(["categoria_predicha_id"], ["categorias.id"]),
        sa.ForeignKeyConstraint(["cliente_id"], ["clientes.id"]),
        sa.ForeignKeyConstraint(["estado_id"], ["estados_ticket.id"]),
        sa.ForeignKeyConstraint(["modulo_id"], ["modulos.id"]),
        sa.ForeignKeyConstraint(["prioridad_final_id"], ["prioridades.id"]),
        sa.ForeignKeyConstraint(["prioridad_sugerida_id"], ["prioridades.id"]),
        sa.ForeignKeyConstraint(["sistema_id"], ["sistemas.id"]),
        sa.ForeignKeyConstraint(["tecnico_asignado_id"], ["usuarios.id"]),
        sa.ForeignKeyConstraint(["usuario_creador_id"], ["usuarios.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("codigo"),
    )
    op.create_index(op.f("ix_tickets_cliente_id"), "tickets", ["cliente_id"], unique=False)
    op.create_index(op.f("ix_tickets_codigo"), "tickets", ["codigo"], unique=False)
    op.create_index(op.f("ix_tickets_estado_id"), "tickets", ["estado_id"], unique=False)
    op.create_index(op.f("ix_tickets_fecha_creacion"), "tickets", ["fecha_creacion"], unique=False)
    op.create_index(op.f("ix_tickets_id"), "tickets", ["id"], unique=False)
    op.create_index(op.f("ix_tickets_sistema_id"), "tickets", ["sistema_id"], unique=False)
    op.create_index(op.f("ix_tickets_tecnico_asignado_id"), "tickets", ["tecnico_asignado_id"], unique=False)
    op.create_index(op.f("ix_tickets_titulo"), "tickets", ["titulo"], unique=False)
    op.create_index(op.f("ix_tickets_usuario_creador_id"), "tickets", ["usuario_creador_id"], unique=False)

    op.create_table(
        "ticket_historial",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ticket_id", sa.Integer(), nullable=False),
        sa.Column("usuario_id", sa.Integer(), nullable=True),
        sa.Column("tipo_evento", sa.String(length=80), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=False),
        sa.Column("valor_anterior", sa.String(length=255), nullable=True),
        sa.Column("valor_nuevo", sa.String(length=255), nullable=True),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["ticket_id"], ["tickets.id"]),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ticket_historial_fecha"), "ticket_historial", ["fecha"], unique=False)
    op.create_index(op.f("ix_ticket_historial_id"), "ticket_historial", ["id"], unique=False)
    op.create_index(op.f("ix_ticket_historial_ticket_id"), "ticket_historial", ["ticket_id"], unique=False)
    op.create_index(op.f("ix_ticket_historial_tipo_evento"), "ticket_historial", ["tipo_evento"], unique=False)
    op.create_index(op.f("ix_ticket_historial_usuario_id"), "ticket_historial", ["usuario_id"], unique=False)

    op.create_table(
        "ticket_mensajes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ticket_id", sa.Integer(), nullable=False),
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("mensaje", sa.Text(), nullable=False),
        sa.Column("es_interno", sa.Boolean(), nullable=False),
        sa.Column("fecha", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["ticket_id"], ["tickets.id"]),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ticket_mensajes_fecha"), "ticket_mensajes", ["fecha"], unique=False)
    op.create_index(op.f("ix_ticket_mensajes_id"), "ticket_mensajes", ["id"], unique=False)
    op.create_index(op.f("ix_ticket_mensajes_ticket_id"), "ticket_mensajes", ["ticket_id"], unique=False)
    op.create_index(op.f("ix_ticket_mensajes_usuario_id"), "ticket_mensajes", ["usuario_id"], unique=False)

    op.create_table(
        "notificaciones",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("ticket_id", sa.Integer(), nullable=True),
        sa.Column("tipo", sa.String(length=80), nullable=False),
        sa.Column("titulo", sa.String(length=160), nullable=False),
        sa.Column("mensaje", sa.Text(), nullable=False),
        sa.Column("leida", sa.Boolean(), nullable=False),
        sa.Column("fecha_creacion", sa.DateTime(), nullable=False),
        sa.Column("fecha_lectura", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["ticket_id"], ["tickets.id"]),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_notificaciones_fecha_creacion"), "notificaciones", ["fecha_creacion"], unique=False)
    op.create_index(op.f("ix_notificaciones_id"), "notificaciones", ["id"], unique=False)
    op.create_index(op.f("ix_notificaciones_ticket_id"), "notificaciones", ["ticket_id"], unique=False)
    op.create_index(op.f("ix_notificaciones_tipo"), "notificaciones", ["tipo"], unique=False)
    op.create_index(op.f("ix_notificaciones_usuario_id"), "notificaciones", ["usuario_id"], unique=False)

    op.bulk_insert(
        sa.table("roles", sa.column("nombre", sa.String())),
        [{"nombre": "CLIENTE"}, {"nombre": "TECNICO"}, {"nombre": "ADMINISTRADOR"}],
    )
    op.bulk_insert(
        sa.table(
            "categorias",
            sa.column("nombre", sa.String()),
            sa.column("descripcion", sa.Text()),
            sa.column("activo", sa.Boolean()),
        ),
        [
            {"nombre": "ERROR", "descripcion": "Falla o comportamiento incorrecto del sistema.", "activo": True},
            {"nombre": "CONSULTA", "descripcion": "Pregunta funcional o tecnica.", "activo": True},
            {"nombre": "REQUERIMIENTO", "descripcion": "Nueva necesidad o mejora solicitada.", "activo": True},
            {"nombre": "CONFIGURACION", "descripcion": "Ajuste de parametros, accesos o entorno.", "activo": True},
        ],
    )
    op.bulk_insert(
        sa.table("prioridades", sa.column("nombre", sa.String()), sa.column("nivel", sa.Integer())),
        [
            {"nombre": "BAJA", "nivel": 1},
            {"nombre": "MEDIA", "nivel": 2},
            {"nombre": "ALTA", "nivel": 3},
            {"nombre": "CRITICA", "nivel": 4},
        ],
    )
    op.bulk_insert(
        sa.table("estados_ticket", sa.column("nombre", sa.String()), sa.column("orden", sa.Integer())),
        [
            {"nombre": "PENDIENTE", "orden": 1},
            {"nombre": "ASIGNADO", "orden": 2},
            {"nombre": "EN_PROCESO", "orden": 3},
            {"nombre": "RESUELTO", "orden": 4},
            {"nombre": "CERRADO", "orden": 5},
        ],
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_notificaciones_usuario_id"), table_name="notificaciones")
    op.drop_index(op.f("ix_notificaciones_tipo"), table_name="notificaciones")
    op.drop_index(op.f("ix_notificaciones_ticket_id"), table_name="notificaciones")
    op.drop_index(op.f("ix_notificaciones_id"), table_name="notificaciones")
    op.drop_index(op.f("ix_notificaciones_fecha_creacion"), table_name="notificaciones")
    op.drop_table("notificaciones")

    op.drop_index(op.f("ix_ticket_mensajes_usuario_id"), table_name="ticket_mensajes")
    op.drop_index(op.f("ix_ticket_mensajes_ticket_id"), table_name="ticket_mensajes")
    op.drop_index(op.f("ix_ticket_mensajes_id"), table_name="ticket_mensajes")
    op.drop_index(op.f("ix_ticket_mensajes_fecha"), table_name="ticket_mensajes")
    op.drop_table("ticket_mensajes")

    op.drop_index(op.f("ix_ticket_historial_usuario_id"), table_name="ticket_historial")
    op.drop_index(op.f("ix_ticket_historial_tipo_evento"), table_name="ticket_historial")
    op.drop_index(op.f("ix_ticket_historial_ticket_id"), table_name="ticket_historial")
    op.drop_index(op.f("ix_ticket_historial_id"), table_name="ticket_historial")
    op.drop_index(op.f("ix_ticket_historial_fecha"), table_name="ticket_historial")
    op.drop_table("ticket_historial")

    op.drop_index(op.f("ix_tickets_usuario_creador_id"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_titulo"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_tecnico_asignado_id"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_sistema_id"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_id"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_fecha_creacion"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_estado_id"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_codigo"), table_name="tickets")
    op.drop_index(op.f("ix_tickets_cliente_id"), table_name="tickets")
    op.drop_table("tickets")

    op.drop_index(op.f("ix_modulos_sistema_id"), table_name="modulos")
    op.drop_index(op.f("ix_modulos_nombre"), table_name="modulos")
    op.drop_index(op.f("ix_modulos_id"), table_name="modulos")
    op.drop_table("modulos")

    op.drop_index(op.f("ix_sistemas_nombre"), table_name="sistemas")
    op.drop_index(op.f("ix_sistemas_id"), table_name="sistemas")
    op.drop_index(op.f("ix_sistemas_cliente_id"), table_name="sistemas")
    op.drop_table("sistemas")

    op.drop_index(op.f("ix_usuarios_rol_id"), table_name="usuarios")
    op.drop_index(op.f("ix_usuarios_id"), table_name="usuarios")
    op.drop_index(op.f("ix_usuarios_correo"), table_name="usuarios")
    op.drop_index(op.f("ix_usuarios_cliente_id"), table_name="usuarios")
    op.drop_table("usuarios")

    op.drop_index(op.f("ix_estados_ticket_orden"), table_name="estados_ticket")
    op.drop_index(op.f("ix_estados_ticket_nombre"), table_name="estados_ticket")
    op.drop_index(op.f("ix_estados_ticket_id"), table_name="estados_ticket")
    op.drop_table("estados_ticket")

    op.drop_index(op.f("ix_prioridades_nivel"), table_name="prioridades")
    op.drop_index(op.f("ix_prioridades_nombre"), table_name="prioridades")
    op.drop_index(op.f("ix_prioridades_id"), table_name="prioridades")
    op.drop_table("prioridades")

    op.drop_index(op.f("ix_categorias_nombre"), table_name="categorias")
    op.drop_index(op.f("ix_categorias_id"), table_name="categorias")
    op.drop_table("categorias")

    op.drop_index(op.f("ix_clientes_ruc"), table_name="clientes")
    op.drop_index(op.f("ix_clientes_razon_social"), table_name="clientes")
    op.drop_index(op.f("ix_clientes_id"), table_name="clientes")
    op.drop_table("clientes")

    op.drop_index(op.f("ix_roles_nombre"), table_name="roles")
    op.drop_index(op.f("ix_roles_id"), table_name="roles")
    op.drop_table("roles")
