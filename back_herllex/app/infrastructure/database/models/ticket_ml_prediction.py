from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.database import Base


class TicketMlPrediction(Base):
    __tablename__ = "ticket_ml_predicciones"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(ForeignKey("tickets.id", ondelete="CASCADE"), unique=True, nullable=False)
    modelo_version: Mapped[str] = mapped_column(String(30), nullable=False)
    fecha_prediccion: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    margenes: Mapped[dict] = mapped_column(JSON, nullable=False)
