from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import AssignTechnicianCommand, ReviewMlDecisionCommand
from app.application.tickets.common import notify_technician_assignment, required_ticket, run_transaction
from app.application.tickets.review_ml_decision import ReviewMlDecision
from app.domain.exceptions import DomainValidationError
from app.domain.tickets.enums import TicketStatusName
from app.domain.tickets.policies import ensure_can_supervise_ticket


class AssignTechnician:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: AssignTechnicianCommand) -> int:
        ensure_can_supervise_ticket(command.actor.role)
        ticket = required_ticket(self.uow, command.ticket_id)
        if ticket.status is TicketStatusName.CERRADO:
            raise DomainValidationError("No se puede asignar tecnico a un ticket CERRADO.")
        if not self.uow.is_active_technician(command.technician_id):
            raise DomainValidationError("Solo se puede asignar un usuario tecnico activo.")
        assignment_changed = ticket.assigned_technician_id != command.technician_id
        status_will_change = ticket.status is TicketStatusName.PENDIENTE
        if not assignment_changed and not status_will_change:
            return ticket.id

        if self.uow.has_ml_prediction(ticket.id):
            if ticket.final_category_id is None or ticket.final_priority_id is None:
                raise DomainValidationError("La decision ML actual esta incompleta.")
            return ReviewMlDecision(self.uow, self.now).execute(ReviewMlDecisionCommand(
                actor=command.actor, ticket_id=ticket.id, category_id=ticket.final_category_id,
                priority_id=ticket.final_priority_id, technician_id=command.technician_id,
            ))

        def changes() -> int:
            changed_at = self.now()
            old_name, new_name = self.uow.assign_technician(ticket.id, command.technician_id, changed_at)
            if status_will_change:
                self.uow.change_status(
                    ticket.id,
                    TicketStatusName.ASIGNADO.value,
                    changed_at,
                )
            if assignment_changed:
                action = "Ticket asignado" if old_name is None else "Ticket reasignado"
                self.uow.add_history(
                    ticket.id,
                    command.actor.id,
                    "ASIGNACION_TECNICO",
                    f"{action} a {new_name}.",
                    old_name,
                    new_name,
                )
                notify_technician_assignment(
                    self.uow,
                    ticket_id=ticket.id,
                    ticket_code=ticket.codigo,
                    previous_technician_id=ticket.assigned_technician_id,
                    new_technician_id=command.technician_id,
                )
            if status_will_change:
                self.uow.add_history(
                    ticket.id,
                    command.actor.id,
                    "CAMBIO_ESTADO",
                    "Estado cambiado de PENDIENTE a ASIGNADO por asignacion de tecnico.",
                    TicketStatusName.PENDIENTE.value,
                    TicketStatusName.ASIGNADO.value,
                )
            return ticket.id

        return run_transaction(self.uow, changes)
