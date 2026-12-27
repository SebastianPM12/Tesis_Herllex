from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.change_status import ChangeTicketStatus, ResolveTicket, StartTicket
from app.application.tickets.commands import ChangeStatusCommand, ResolveTicketCommand, TicketActorCommand
from app.application.tickets.customer_decision import CustomerDecision
from app.application.tickets.exceptional_status import ExceptionalStatusChange
from app.domain.exceptions import DomainResourceNotFoundError
from app.domain.tickets.enums import TicketStatusName
from app.domain.users.roles import RoleName


class UpdateTicketStatus:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: ChangeStatusCommand, *, status_id: int | None = None) -> int:
        target = self.uow.status_name_for_id(status_id) if status_id else command.target_status
        if not target:
            raise DomainResourceNotFoundError("Estado de ticket no encontrado.")
        normalized = target.strip().upper().replace(" ", "_")
        actor = command.actor
        ticket_id = command.ticket_id

        if actor.role is RoleName.ADMINISTRADOR and normalized != TicketStatusName.CERRADO.value:
            return ExceptionalStatusChange(self.uow, self.now).execute(
                ChangeStatusCommand(actor, ticket_id, normalized, command.solution)
            )
        if normalized == TicketStatusName.EN_PROCESO.value:
            return StartTicket(self.uow, self.now).execute(TicketActorCommand(actor, ticket_id))
        if normalized == TicketStatusName.RESUELTO.value:
            return ResolveTicket(self.uow, self.now).execute(
                ResolveTicketCommand(actor, ticket_id, command.solution or "")
            )
        if normalized == TicketStatusName.CERRADO.value and actor.role in {RoleName.CLIENTE, RoleName.ADMINISTRADOR}:
            return CustomerDecision(self.uow, self.now).execute(
                TicketActorCommand(actor, ticket_id), conform=True
            )
        return ChangeTicketStatus(self.uow, self.now).execute(
            ChangeStatusCommand(actor, ticket_id, normalized, command.solution)
        )
