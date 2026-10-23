from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import ChangeStatusCommand, ResolveTicketCommand, TicketActorCommand
from app.application.tickets.common import customer_recipients, required_ticket, run_transaction
from app.domain.exceptions import DomainValidationError
from app.domain.tickets.enums import TicketStatusName
from app.domain.tickets.policies import ensure_status_assignment_consistency, ensure_transition_allowed


EVENT_BY_STATUS = {
    TicketStatusName.RESUELTO: ("TICKET_RESUELTO", "Ticket marcado como resuelto."),
    TicketStatusName.CERRADO: ("TICKET_CERRADO", "Ticket cerrado con conformidad del cliente."),
}


class ChangeTicketStatus:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: ChangeStatusCommand) -> int:
        ticket = required_ticket(self.uow, command.ticket_id)
        try:
            target = TicketStatusName(command.target_status)
        except ValueError as exc:
            raise DomainValidationError("Estado de ticket no encontrado.") from exc

        ensure_status_assignment_consistency(
            target_status=target,
            assigned_technician_id=ticket.assigned_technician_id,
        )
        ensure_transition_allowed(
            actor_role=command.actor.role,
            actor_id=command.actor.id,
            creator_id=ticket.creator_id,
            assigned_technician_id=ticket.assigned_technician_id,
            current_status=ticket.status,
            target_status=target,
        )
        if ticket.status is target:
            return ticket.id

        solution = command.solution.strip() if command.solution else None
        if target is TicketStatusName.RESUELTO and not solution:
            raise DomainValidationError("La solucion es obligatoria para marcar el ticket como RESUELTO.")
        if target is TicketStatusName.CERRADO and not ticket.solution:
            raise DomainValidationError("No se puede cerrar un ticket sin solucion registrada.")
        if solution and target is not TicketStatusName.RESUELTO:
            raise DomainValidationError("La solucion solo puede registrarse al resolver el ticket.")

        def changes() -> int:
            changed_at = self.now()
            self.uow.change_status(ticket.id, target.value, changed_at, solution)
            event, description = EVENT_BY_STATUS.get(
                target,
                ("CAMBIO_ESTADO", f"Estado cambiado de {ticket.status.value} a {target.value}."),
            )
            self.uow.add_history(
                ticket.id,
                command.actor.id,
                event,
                description,
                ticket.status.value,
                target.value,
            )
            if solution:
                self.uow.add_history(
                    ticket.id,
                    command.actor.id,
                    "SOLUCION_REGISTRADA",
                    "Solucion registrada.",
                    ticket.solution,
                    solution,
                )
            should_notify_creator = target is TicketStatusName.CERRADO or (
                (command.actor.id != ticket.creator_id or not ticket.creator_is_client)
                and target in {TicketStatusName.EN_PROCESO, TicketStatusName.RESUELTO}
            )
            if should_notify_creator:
                for recipient_id in customer_recipients(self.uow, ticket):
                    self.uow.add_notification(
                        recipient_id,
                        event,
                        f"Actualizacion del ticket {ticket.codigo}",
                        description,
                        ticket.id,
                    )
            return ticket.id

        return run_transaction(self.uow, changes)


class StartTicket:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.change = ChangeTicketStatus(uow, now)

    def execute(self, command: TicketActorCommand) -> int:
        return self.change.execute(
            ChangeStatusCommand(
                actor=command.actor,
                ticket_id=command.ticket_id,
                target_status=TicketStatusName.EN_PROCESO.value,
            )
        )


class ResolveTicket:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.change = ChangeTicketStatus(uow, now)

    def execute(self, command: ResolveTicketCommand) -> int:
        return self.change.execute(
            ChangeStatusCommand(
                actor=command.actor,
                ticket_id=command.ticket_id,
                target_status=TicketStatusName.RESUELTO.value,
                solution=command.solution,
            )
        )


class ConfirmTicketClosure:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.change = ChangeTicketStatus(uow, now)

    def execute(self, command: TicketActorCommand) -> int:
        return self.change.execute(
            ChangeStatusCommand(
                actor=command.actor,
                ticket_id=command.ticket_id,
                target_status=TicketStatusName.CERRADO.value,
            )
        )
