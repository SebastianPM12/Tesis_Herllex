from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.time import utc_now
from app.infrastructure.database.database import Base


class User(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    cliente_id: Mapped[int | None] = mapped_column(ForeignKey("clientes.id"), nullable=True, index=True)
    rol_id: Mapped[int] = mapped_column(ForeignKey("roles.id"), nullable=False, index=True)
    nombres: Mapped[str] = mapped_column(String(100), nullable=False)
    apellidos: Mapped[str] = mapped_column(String(100), nullable=False)
    correo: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    telefono: Mapped[str | None] = mapped_column(String(30), nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    debe_cambiar_password: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime, default=utc_now, nullable=False)
    fecha_actualizacion: Mapped[datetime] = mapped_column(
        DateTime,
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    cliente: Mapped["Client | None"] = relationship(back_populates="usuarios")
    rol: Mapped["Role"] = relationship(back_populates="usuarios")
    tickets_creados: Mapped[list["Ticket"]] = relationship(
        foreign_keys="Ticket.usuario_creador_id",
        back_populates="usuario_creador",
    )
    tickets_asignados: Mapped[list["Ticket"]] = relationship(
        foreign_keys="Ticket.tecnico_asignado_id",
        back_populates="tecnico",
    )
    historial: Mapped[list["TicketHistory"]] = relationship(back_populates="usuario")
    notificaciones: Mapped[list["Notification"]] = relationship(back_populates="usuario")
    adjuntos_subidos: Mapped[list["TicketAttachment"]] = relationship(back_populates="usuario")
