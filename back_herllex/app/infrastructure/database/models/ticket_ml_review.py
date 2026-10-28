from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.database import Base


class TicketMlReview(Base):
    __tablename__ = "ticket_ml_revisiones"
    __table_args__ = (
        CheckConstraint("resultado IN ('VALIDADO', 'CORREGIDO')", name="ck_ticket_ml_revisiones_resultado"),
        Index("ix_ticket_ml_revisiones_ticket_fecha", "ticket_id", "fecha", "id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False)
    supervisor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    supervisor_nombre: Mapped[str] = mapped_column(String(201), nullable=False)
    resultado: Mapped[str] = mapped_column(String(10), nullable=False)
    categoria_anterior_id: Mapped[int | None] = mapped_column(ForeignKey("categorias.id"))
    categoria_anterior_nombre: Mapped[str | None] = mapped_column(String(100))
    categoria_final_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"), nullable=False)
    categoria_final_nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    prioridad_anterior_id: Mapped[int | None] = mapped_column(ForeignKey("prioridades.id"))
    prioridad_anterior_nombre: Mapped[str | None] = mapped_column(String(50))
    prioridad_final_id: Mapped[int] = mapped_column(ForeignKey("prioridades.id"), nullable=False)
    prioridad_final_nombre: Mapped[str] = mapped_column(String(50), nullable=False)
    tecnico_anterior_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"))
    tecnico_anterior_nombre: Mapped[str | None] = mapped_column(String(201))
    tecnico_final_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    tecnico_final_nombre: Mapped[str] = mapped_column(String(201), nullable=False)
    fecha: Mapped[datetime] = mapped_column(DateTime, nullable=False)
