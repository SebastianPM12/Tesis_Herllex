from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import ChangePriorityCommand, ReviewMlDecisionCommand
from app.application.tickets.common import required_ticket, run_transaction
from app.application.tickets.review_ml_decision import ReviewMlDecision
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.policies import ensure_can_supervise_ticket


class ChangePriority:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: ChangePriorityCommand) -> int:
        ensure_can_supervise_ticket(command.actor.role)
        ticket = required_ticket(self.uow, command.ticket_id)
        if not self.uow.priority_exists(command.priority_id):
            raise DomainResourceNotFoundError("Prioridad no encontrada.")
        if ticket.final_priority_id == command.priority_id:
            return ticket.id
        if self.uow.has_ml_prediction(ticket.id):
            if ticket.final_category_id is None or ticket.assigned_technician_id is None:
                raise DomainValidationError("La decision ML actual esta incompleta.")
            return ReviewMlDecision(self.uow, self.now).execute(ReviewMlDecisionCommand(
                actor=command.actor, ticket_id=ticket.id, category_id=ticket.final_category_id,
                priority_id=command.priority_id, technician_id=ticket.assigned_technician_id,
            ))
        def changes() -> int:
            old_name, new_name = self.uow.change_priority(ticket.id, command.priority_id, self.now())
            self.uow.add_history(
                ticket.id,
                command.actor.id,
                "CAMBIO_PRIORIDAD",
                "Prioridad final actualizada.",
                old_name,
                new_name,
            )
            return ticket.id

        return run_transaction(self.uow, changes)
