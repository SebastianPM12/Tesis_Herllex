from sqlalchemy.orm import Session

from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.repositories.catalog_repository import CatalogRepository


class CatalogService:
    def __init__(self, db: Session) -> None:
        self.catalogs = CatalogRepository(db)

    def list_categories(self) -> list[Category]:
        return self.catalogs.list_categories()

    def list_roles(self) -> list[Role]:
        return self.catalogs.list_roles()

    def list_priorities(self) -> list[Priority]:
        return self.catalogs.list_priorities()

    def list_statuses(self) -> list[TicketStatus]:
        return self.catalogs.list_statuses()
