import unicodedata
from typing import TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.repositories.base_repository import BaseRepository


NamedModel = TypeVar("NamedModel", Category, Priority, Role, TicketStatus)


def normalize_catalog_name(value: str) -> str:
    no_accents = "".join(
        character
        for character in unicodedata.normalize("NFD", value)
        if unicodedata.category(character) != "Mn"
    )
    return no_accents.strip().upper().replace(" ", "_").replace("-", "_")


class CatalogRepository:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.roles = BaseRepository[Role](db, Role)
        self.categories = BaseRepository[Category](db, Category)
        self.priorities = BaseRepository[Priority](db, Priority)
        self.statuses = BaseRepository[TicketStatus](db, TicketStatus)

    def get_role_by_name(self, name: str) -> Role | None:
        return self.db.scalar(select(Role).where(Role.nombre == normalize_catalog_name(name)))

    def get_status_by_name(self, name: str) -> TicketStatus | None:
        return self.db.scalar(select(TicketStatus).where(TicketStatus.nombre == normalize_catalog_name(name)))

    def get_named_record(self, model: type[NamedModel], value: int | str | None) -> NamedModel | None:
        if value is None:
            return None
        if isinstance(value, int) or str(value).isdigit():
            return self.db.get(model, int(value))
        return self.db.scalar(select(model).where(model.nombre == normalize_catalog_name(str(value))))

    def list_categories(self) -> list[Category]:
        return list(self.db.scalars(select(Category).order_by(Category.nombre.asc())).all())

    def list_roles(self) -> list[Role]:
        return list(self.db.scalars(select(Role).order_by(Role.nombre.asc())).all())

    def list_priorities(self) -> list[Priority]:
        return list(self.db.scalars(select(Priority).order_by(Priority.nivel.asc())).all())

    def list_statuses(self) -> list[TicketStatus]:
        return list(self.db.scalars(select(TicketStatus).order_by(TicketStatus.orden.asc())).all())
