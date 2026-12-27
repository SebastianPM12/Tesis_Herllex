from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, ForeignKey, Numeric, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.database.database import Base


class Ticket(Base):
    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(primary_key=True)

    codigo: Mapped[str] = mapped_column(
        String(30),
        unique=True,
        nullable=False,
    )

    cliente_id: Mapped[int] = mapped_column(
        ForeignKey("clientes.id"),
        nullable=False,
    )

    usuario_creador_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id"),
        nullable=False,
    )

    sistema_id: Mapped[int] = mapped_column(
        ForeignKey("sistemas.id"),
        nullable=False,
    )

    titulo: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    descripcion: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    es_historico: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    categoria_predicha_id: Mapped[int | None] = mapped_column(
        ForeignKey("categorias.id"),
        nullable=True,
    )

    categoria_final_id: Mapped[int | None] = mapped_column(
        ForeignKey("categorias.id"),
        nullable=True,
    )

    confianza_clasificacion: Mapped[Decimal | None] = mapped_column(
        Numeric(5, 4),
        nullable=True,
    )

    prioridad_sugerida_id: Mapped[int | None] = mapped_column(
        ForeignKey("prioridades.id"),
        nullable=True,
    )

    prioridad_final_id: Mapped[int | None] = mapped_column(
        ForeignKey("prioridades.id"),
        nullable=True,
    )

    tecnico_asignado_id: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id"),
        nullable=True,
    )

    tecnico_sugerido_id: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id"),
        nullable=True,
        index=True,
    )

    estado_id: Mapped[int] = mapped_column(
        ForeignKey("estados_ticket.id"),
        nullable=False,
    )

    solucion: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    fecha_creacion: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    fecha_clasificacion: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    fecha_asignacion: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    fecha_primera_respuesta: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    fecha_resolucion: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    fecha_cierre: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    fecha_actualizacion: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    cliente: Mapped["Client"] = relationship(back_populates="tickets")

    usuario_creador: Mapped["User"] = relationship(
        foreign_keys=[usuario_creador_id],
        back_populates="tickets_creados",
    )

    sistema: Mapped["System"] = relationship(back_populates="tickets")

    categoria_predicha: Mapped["Category | None"] = relationship(
        foreign_keys=[categoria_predicha_id]
    )

    categoria_final: Mapped["Category | None"] = relationship(
        foreign_keys=[categoria_final_id]
    )

    prioridad_sugerida: Mapped["Priority | None"] = relationship(
        foreign_keys=[prioridad_sugerida_id]
    )

    prioridad_final: Mapped["Priority | None"] = relationship(
        foreign_keys=[prioridad_final_id]
    )

    tecnico: Mapped["User | None"] = relationship(
        foreign_keys=[tecnico_asignado_id],
        back_populates="tickets_asignados",
    )

    tecnico_sugerido: Mapped["User | None"] = relationship(
        foreign_keys=[tecnico_sugerido_id],
    )

    estado: Mapped["TicketStatus"] = relationship()

    historial: Mapped[list["TicketHistory"]] = relationship(
        back_populates="ticket",
        cascade="all, delete-orphan",
    )
    decisiones: Mapped[list["TicketDecision"]] = relationship(back_populates="ticket")
    adjuntos: Mapped[list["TicketAttachment"]] = relationship(
        back_populates="ticket",
        cascade="all, delete-orphan",
    )
