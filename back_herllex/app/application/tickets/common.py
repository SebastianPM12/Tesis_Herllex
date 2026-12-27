from collections.abc import Callable
from typing import TypeVar

from app.application.ports.ticket_uow import TicketUnitOfWork
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.entities import TicketSnapshot


def customer_recipients(uow: TicketUnitOfWork, ticket: TicketSnapshot) -> list[int]:
    # The creator is the person who can decide on the solution, whether client or admin.
    return [ticket.creator_id]


def notify_technician_assignment(
    uow: TicketUnitOfWork,
    *,
    ticket_id: int,
    ticket_code: str,
    previous_technician_id: int | None,
    new_technician_id: int,
) -> None:
    if previous_technician_id == new_technician_id:
        return
    if previous_technician_id is None:
        title = "Nuevo ticket asignado"
        message = f"Se te asignó el ticket {ticket_code}. Revisa el caso para iniciar la atención."
    else:
        title = "Ticket reasignado a ti"
        message = f"Ahora eres responsable del ticket {ticket_code}. Revisa el caso para continuar la atención."
    uow.add_notification(new_technician_id, "TICKET_ASIGNADO", title, message, ticket_id)
    if previous_technician_id is not None:
        # The former technician no longer has permission to open the ticket.
        uow.add_notification(
            previous_technician_id,
            "TICKET_REASIGNADO",
            "Ticket reasignado",
            f"El ticket {ticket_code} fue reasignado. Ya no está bajo tu responsabilidad.",
            None,
        )


def required_ticket(uow: TicketUnitOfWork, ticket_id: int) -> TicketSnapshot:
    ticket = uow.get_ticket(ticket_id)
    if ticket is None:
        raise DomainResourceNotFoundError("Ticket no encontrado.")
    if ticket.is_historical:
        raise DomainValidationError("Los tickets del pretest son de solo lectura.")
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
