from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import CreateTicketCommand
from app.application.tickets.common import run_transaction
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.policies import ensure_can_create_ticket


class CreateTicket:
    def __init__(self, uow: TicketUnitOfWork) -> None:
        self.uow = uow

    def execute(self, command: CreateTicketCommand) -> int:
        ensure_can_create_ticket(command.actor.role)
        if command.actor.role.value == "CLIENTE":
            if command.client_id is not None:
                raise DomainValidationError("El cliente no puede seleccionar otra empresa.")
            client_id = command.actor.client_id
        else:
            client_id = command.client_id
        if client_id is None:
            raise DomainValidationError("Selecciona una empresa cliente.")
        if not self.uow.client_is_active(client_id):
            raise DomainResourceNotFoundError("Cliente activo no encontrado.")
        if not self.uow.client_has_active_system(client_id, command.system_id):
            raise DomainResourceNotFoundError("Sistema no encontrado para este cliente.")

        def changes() -> int:
            ticket = self.uow.create_pending_ticket(
                client_id=client_id,
                creator_id=command.actor.id,
                system_id=command.system_id,
                title=command.title.strip(),
                description=command.description.strip(),
            )
            self.uow.add_history(
                ticket.id,
                command.actor.id,
                "TICKET_CREADO",
                f"Ticket {ticket.codigo} creado.",
            )
            for admin_id in self.uow.active_admin_ids():
                if admin_id != command.actor.id:
                    self.uow.add_notification(
                        admin_id,
                        "TICKET_CREADO",
                        "Nuevo ticket creado",
                        f"Se registro el ticket {ticket.codigo}.",
                        ticket.id,
                    )
            return ticket.id

        return run_transaction(self.uow, changes)
