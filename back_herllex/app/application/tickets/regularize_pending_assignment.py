from collections.abc import Callable
from datetime import datetime

from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.common import run_transaction
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.enums import TicketStatusName


class RegularizePendingAssignment:
    """Repair a legacy pending ticket that already has a valid assignment."""

    def __init__(self, uow: TicketUnitOfWork, now: Callable[[], datetime]) -> None:
        self.uow = uow
        self.now = now

    def execute(self, ticket_id: int) -> int:
        def changes() -> int:
            ticket = self.uow.get_ticket_for_update(ticket_id)
            if ticket is None:
                raise DomainResourceNotFoundError("Ticket no encontrado.")
            if ticket.status is TicketStatusName.ASIGNADO and ticket.assigned_technician_id is not None:
                return ticket.id
            if ticket.status is not TicketStatusName.PENDIENTE or ticket.assigned_technician_id is None:
                raise DomainValidationError("El ticket no tiene una asignacion pendiente de regularizar.")
            if not self.uow.is_active_technician(ticket.assigned_technician_id):
                raise DomainValidationError("El tecnico historicamente asignado ya no esta activo.")

            self.uow.change_status(ticket.id, TicketStatusName.ASIGNADO.value, self.now())
            self.uow.add_history(
                ticket.id,
                None,
                "CAMBIO_ESTADO",
                "Estado regularizado de PENDIENTE a ASIGNADO; se conserva la asignacion historica.",
                TicketStatusName.PENDIENTE.value,
                TicketStatusName.ASIGNADO.value,
            )
            return ticket.id

        return run_transaction(self.uow, changes)
