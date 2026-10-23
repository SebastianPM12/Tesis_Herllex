from collections.abc import Callable
from typing import TypeVar

from app.application.ports.ticket_uow import TicketUnitOfWork
from app.domain.exceptions import DomainResourceNotFoundError
from app.domain.tickets.entities import TicketSnapshot


def customer_recipients(uow: TicketUnitOfWork, ticket: TicketSnapshot) -> list[int]:
    if ticket.creator_is_client:
        return [ticket.creator_id]
    return list(uow.active_client_user_ids(ticket.client_id))


def required_ticket(uow: TicketUnitOfWork, ticket_id: int) -> TicketSnapshot:
    ticket = uow.get_ticket(ticket_id)
    if ticket is None:
        raise DomainResourceNotFoundError("Ticket no encontrado.")
    return ticket


Result = TypeVar("Result")


def run_transaction(uow: TicketUnitOfWork, operation: Callable[[], Result]) -> Result:
    try:
        result = operation()
        uow.commit()
        return result
    except Exception:
        uow.rollback()
        raise
