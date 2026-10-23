from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.database import Base


class TicketStatus(Base):
    __tablename__ = "estados_ticket"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    orden: Mapped[int] = mapped_column(nullable=False)