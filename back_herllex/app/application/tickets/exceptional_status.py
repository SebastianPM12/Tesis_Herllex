from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import ChangeStatusCommand
from app.application.tickets.common import customer_recipients, run_transaction
from app.domain.exceptions import DomainPermissionError, DomainResourceNotFoundError, DomainValidationError, InvalidTicketTransitionError
from app.domain.tickets.enums import RoleName, TicketStatusName
from app.domain.tickets.policies import ensure_status_assignment_consistency


class ExceptionalStatusChange:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: ChangeStatusCommand) -> int:
        if command.actor.role not in {RoleName.ADMINISTRADOR, RoleName.SUPERVISOR_TECNICO}:
            raise DomainPermissionError("No tienes permiso para realizar un cambio excepcional de estado.")
        try:
            target = TicketStatusName(command.target_status)
        except ValueError as exc:
            raise DomainResourceNotFoundError("Estado de ticket no encontrado.") from exc

        def changes() -> int:
            ticket = self.uow.get_ticket_for_update(command.ticket_id)
            if ticket is None:
                raise DomainResourceNotFoundError("Ticket no encontrado.")
            if ticket.status is target:
                return ticket.id
            ensure_status_assignment_consistency(target_status=target, assigned_technician_id=ticket.assigned_technician_id)
            if target in {TicketStatusName.EN_PROCESO, TicketStatusName.RESUELTO} and ticket.assigned_technician_id is None:
                raise InvalidTicketTransitionError("El ticket requiere tecnico asignado.")
            if target is TicketStatusName.CERRADO and ticket.status is not TicketStatusName.RESUELTO:
                raise InvalidTicketTransitionError("Solo se puede cerrar excepcionalmente un ticket RESUELTO.")
            solution = command.solution.strip() if command.solution else None
            if target is TicketStatusName.RESUELTO and not (solution or ticket.solution):
                raise DomainValidationError("La solucion es obligatoria para marcar el ticket como RESUELTO.")
            if target is TicketStatusName.CERRADO and not ticket.solution:
                raise DomainValidationError("No se puede cerrar un ticket sin solucion registrada.")
            if solution and target is not TicketStatusName.RESUELTO:
                raise DomainValidationError("La solucion solo puede registrarse al resolver el ticket.")
            changed_at = self.now()
            self.uow.change_status(ticket.id, target.value, changed_at, solution)
            self.uow.add_history(ticket.id, command.actor.id, "CAMBIO_ESTADO_EXCEPCIONAL", f"Cambio excepcional de {ticket.status.value} a {target.value}.", ticket.status.value, target.value)
            if solution:
                self.uow.add_history(ticket.id, command.actor.id, "SOLUCION_REGISTRADA", "Solucion registrada por cambio excepcional.", ticket.solution, solution)
            if target is TicketStatusName.RESUELTO:
                for recipient_id in customer_recipients(self.uow, ticket):
                    self.uow.add_notification(recipient_id, "TICKET_RESUELTO", "Ticket resuelto", f"El ticket {ticket.codigo} esta resuelto.", ticket.id)
            elif target is TicketStatusName.CERRADO:
                for recipient_id in customer_recipients(self.uow, ticket):
                    self.uow.add_notification(recipient_id, "TICKET_CERRADO", "Ticket cerrado", f"El ticket {ticket.codigo} fue cerrado por excepcion.", ticket.id)
                if ticket.assigned_technician_id is not None:
                    self.uow.add_notification(ticket.assigned_technician_id, "TICKET_CERRADO", "Ticket cerrado", f"El ticket {ticket.codigo} fue cerrado por excepcion.", ticket.id)
            elif target is TicketStatusName.EN_PROCESO and ticket.status in {TicketStatusName.RESUELTO, TicketStatusName.CERRADO}:
                self.uow.add_notification(ticket.assigned_technician_id, "CAMBIO_ESTADO_EXCEPCIONAL", "Ticket en atencion", f"El ticket {ticket.codigo} volvio a atencion por correccion excepcional.", ticket.id)
            return ticket.id

        return run_transaction(self.uow, changes)
