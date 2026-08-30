from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.priority import Priority
from app.models.ticket_status import TicketStatus
from app.repositories.catalog_repository import CatalogRepository


class CatalogService:
    def __init__(self, db: Session) -> None:
        self.catalogs = CatalogRepository(db)

    def list_categories(self) -> list[Category]:
        return self.catalogs.list_categories()

    def list_priorities(self) -> list[Priority]:
        return self.catalogs.list_priorities()

    def list_statuses(self) -> list[TicketStatus]:
        return self.catalogs.list_statuses()
