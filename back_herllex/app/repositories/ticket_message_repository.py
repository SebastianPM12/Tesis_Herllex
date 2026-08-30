from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ticket_message import TicketMessage
from app.repositories.base_repository import BaseRepository


class TicketMessageRepository(BaseRepository[TicketMessage]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, TicketMessage)

    def list_by_ticket(self, ticket_id: int) -> list[TicketMessage]:
        query = select(TicketMessage).where(TicketMessage.ticket_id == ticket_id).order_by(TicketMessage.fecha.asc())
        return list(self.db.scalars(query).all())
