from sqlalchemy.orm import Session

from app.models.ticket_history import TicketHistory
from app.repositories.base_repository import BaseRepository


class TicketHistoryRepository(BaseRepository[TicketHistory]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, TicketHistory)
