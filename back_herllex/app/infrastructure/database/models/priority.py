from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.database import Base


class Priority(Base):
    __tablename__ = "prioridades"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    nivel: Mapped[int] = mapped_column(
    nullable=False,
    unique=True,
)
