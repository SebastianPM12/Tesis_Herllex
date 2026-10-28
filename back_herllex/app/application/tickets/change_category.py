from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import ChangeCategoryCommand, ReviewMlDecisionCommand
from app.application.tickets.common import required_ticket, run_transaction
from app.application.tickets.review_ml_decision import ReviewMlDecision
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.policies import ensure_can_supervise_ticket


class ChangeCategory:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: ChangeCategoryCommand) -> int:
        ensure_can_supervise_ticket(command.actor.role)
        ticket = required_ticket(self.uow, command.ticket_id)
        if not self.uow.category_is_active(command.category_id):
            raise DomainResourceNotFoundError("Categoria no encontrada.")
        if ticket.final_category_id == command.category_id:
            return ticket.id
        if self.uow.has_ml_prediction(ticket.id):
            if ticket.final_priority_id is None or ticket.assigned_technician_id is None:
                raise DomainValidationError("La decision ML actual esta incompleta.")
            return ReviewMlDecision(self.uow, self.now).execute(ReviewMlDecisionCommand(
                actor=command.actor, ticket_id=ticket.id, category_id=command.category_id,
                priority_id=ticket.final_priority_id, technician_id=ticket.assigned_technician_id,
            ))
        def changes() -> int:
            old_name, new_name = self.uow.change_category(ticket.id, command.category_id, self.now())
            self.uow.add_history(
                ticket.id,
                command.actor.id,
                "CLASIFICACION_VALIDADA",
                "Clasificacion final validada.",
                old_name,
                new_name,
            )
            return ticket.id

        return run_transaction(self.uow, changes)
