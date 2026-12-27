from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import ReviewMlDecisionCommand
from app.application.tickets.common import notify_technician_assignment, required_ticket, run_transaction
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.enums import MlReviewResult, TicketStatusName
from app.domain.tickets.policies import ensure_can_supervise_ticket


class ReviewMlDecision:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: ReviewMlDecisionCommand) -> int:
        ensure_can_supervise_ticket(command.actor.role)
        ticket = required_ticket(self.uow, command.ticket_id)
        if not self.uow.has_ml_prediction(ticket.id):
            raise DomainValidationError("Este ticket no tiene una prediccion ML para revisar.")
        changes = (
            ticket.final_category_id != command.category_id,
            ticket.final_priority_id != command.priority_id,
            ticket.assigned_technician_id != command.technician_id,
        )
        if ticket.status is TicketStatusName.CERRADO and any(changes):
            raise DomainValidationError("No se pueden corregir decisiones de un ticket CERRADO.")
        if not self.uow.category_is_active(command.category_id):
            raise DomainResourceNotFoundError("Categoria no encontrada o inactiva.")
        if not self.uow.priority_exists(command.priority_id):
            raise DomainResourceNotFoundError("Prioridad no encontrada.")
        if not self.uow.is_active_technician(command.technician_id):
            raise DomainValidationError("Solo se puede asignar un usuario tecnico activo.")

        def persist() -> int:
            reviewed_at = self.now()
            if changes[0]:
                old, new = self.uow.change_category(ticket.id, command.category_id, reviewed_at)
                self.uow.add_history(ticket.id, command.actor.id, "CLASIFICACION_VALIDADA", "Clasificacion final corregida.", old, new)
            if changes[1]:
                old, new = self.uow.change_priority(ticket.id, command.priority_id, reviewed_at)
                self.uow.add_history(ticket.id, command.actor.id, "CAMBIO_PRIORIDAD", "Prioridad final corregida.", old, new)
            if changes[2]:
                old, new = self.uow.assign_technician(ticket.id, command.technician_id, reviewed_at)
                self.uow.add_history(ticket.id, command.actor.id, "ASIGNACION_TECNICO", "Tecnico reasignado durante revision ML.", old, new)
                notify_technician_assignment(
                    self.uow,
                    ticket_id=ticket.id,
                    ticket_code=ticket.codigo,
                    previous_technician_id=ticket.assigned_technician_id,
                    new_technician_id=command.technician_id,
                )
            if ticket.status is TicketStatusName.PENDIENTE and changes[2]:
                self.uow.change_status(ticket.id, TicketStatusName.ASIGNADO.value, reviewed_at)
                self.uow.add_history(ticket.id, command.actor.id, "CAMBIO_ESTADO", "Estado cambiado a ASIGNADO por asignacion de tecnico.", "PENDIENTE", "ASIGNADO")
            corrected = any(changes)
            self.uow.add_ml_review(
                ticket_id=ticket.id, supervisor_id=command.actor.id,
                result=MlReviewResult.CORREGIDO if corrected else MlReviewResult.VALIDADO,
                category_before_id=ticket.final_category_id, category_after_id=command.category_id,
                priority_before_id=ticket.final_priority_id, priority_after_id=command.priority_id,
                technician_before_id=ticket.assigned_technician_id, technician_after_id=command.technician_id,
                reviewed_at=reviewed_at,
            )
            self.uow.add_history(
                ticket.id, command.actor.id,
                "REVISION_ML_CORREGIDA" if corrected else "REVISION_ML_VALIDADA",
                "Decision automatica revisada y corregida." if corrected else "Valores finales de la decision automatica confirmados sin cambios.",
            )
            return ticket.id

        return run_transaction(self.uow, persist)
