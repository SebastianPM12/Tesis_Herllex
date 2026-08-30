from sqlalchemy.orm import Session

from app.models.ticket import Ticket
from app.models.ticket_history import TicketHistory
from app.models.user import User
from app.repositories.ticket_history_repository import TicketHistoryRepository


class TicketHistoryService:
    def __init__(self, db: Session) -> None:
        self.history = TicketHistoryRepository(db)

    def add_history(
        self,
        ticket: Ticket,
        user: User | None,
        tipo_evento: str,
        descripcion: str,
        valor_anterior: str | None = None,
        valor_nuevo: str | None = None,
    ) -> TicketHistory:
        history = TicketHistory(
            ticket_id=ticket.id,
            usuario_id=user.id if user else None,
            tipo_evento=tipo_evento,
            descripcion=descripcion,
            valor_anterior=valor_anterior,
            valor_nuevo=valor_nuevo,
        )
        return self.history.add(history)
