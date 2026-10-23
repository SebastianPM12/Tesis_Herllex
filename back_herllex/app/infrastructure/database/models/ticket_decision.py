from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infrastructure.time import utc_now
from app.infrastructure.database.database import Base


class TicketDecision(Base):
    __tablename__ = "ticket_decisiones"
    __table_args__ = (
        CheckConstraint("decision IN ('CONFORME', 'NO_CONFORME', 'CIERRE_AUTOMATICO')", name="ck_ticket_decision_tipo"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(ForeignKey("tickets.id"), nullable=False, index=True)
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"), nullable=True)
    decision: Mapped[str] = mapped_column(String(30), nullable=False)
    motivo: Mapped[str | None] = mapped_column(Text, nullable=True)
    fecha: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utc_now)

    ticket: Mapped["Ticket"] = relationship(back_populates="decisiones")
