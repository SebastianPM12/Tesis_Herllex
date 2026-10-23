from datetime import timedelta

from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import TicketActorCommand
from app.application.tickets.common import customer_recipients, run_transaction
from app.domain.exceptions import DomainPermissionError, DomainResourceNotFoundError, DomainValidationError, InvalidTicketTransitionError
from app.domain.tickets.enums import RoleName, TicketStatusName


class CustomerDecision:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self, command: TicketActorCommand, *, conform: bool, reason: str | None = None, correction: bool = False) -> int:
        if command.actor.role is not RoleName.CLIENTE:
            raise DomainPermissionError("Solo un cliente puede registrar conformidad.")

        def changes() -> int:
            ticket = self.uow.get_ticket_for_update(command.ticket_id)
            if ticket is None:
                raise DomainResourceNotFoundError("Ticket no encontrado.")
            if command.actor.client_id is None or command.actor.client_id != ticket.client_id:
                raise DomainPermissionError("No tienes permiso para validar este ticket.")
            if ticket.creator_is_client and command.actor.id != ticket.creator_id:
                raise DomainPermissionError("Solo quien creo el ticket puede validar su solucion.")
            decided_at = self.now()
            clean_reason = reason.strip() if reason else ""
            if correction:
                latest = self.uow.latest_decision(ticket.id)
                if ticket.status is not TicketStatusName.CERRADO or latest is None or latest.decision != "CONFORME" or ticket.closed_at != latest.decided_at:
                    raise InvalidTicketTransitionError("Solo puedes corregir un cierre por conformidad.")
                if latest.user_id != command.actor.id:
                    raise DomainPermissionError("Solo quien dio conformidad puede corregirla.")
                if decided_at > latest.decided_at + timedelta(hours=24):
                    raise InvalidTicketTransitionError("El plazo de 24 horas para corregir la conformidad ha finalizado.")
            elif ticket.status is not TicketStatusName.RESUELTO:
                raise InvalidTicketTransitionError("Solo puedes validar un ticket RESUELTO.")
            if not conform and not clean_reason:
                raise DomainValidationError("Debes indicar el motivo de la no conformidad.")
            if conform and not ticket.solution:
                raise DomainValidationError("No se puede cerrar un ticket sin solucion registrada.")
            if not conform and ticket.assigned_technician_id is None:
                raise InvalidTicketTransitionError("El ticket no tiene tecnico asignado para continuar la atencion.")
            if conform and correction:
                raise DomainValidationError("La correccion debe indicar no conformidad.")
            old_status = ticket.status.value
            new_status = TicketStatusName.CERRADO if conform else TicketStatusName.EN_PROCESO
            decision = "CONFORME" if conform else "NO_CONFORME"
            self.uow.add_decision(ticket.id, command.actor.id, decision, clean_reason or None, decided_at)
            self.uow.change_status(ticket.id, new_status.value, decided_at)
            event = "CONFORMIDAD_CORREGIDA" if correction else "TICKET_CERRADO" if conform else "CLIENTE_NO_CONFORME"
            description = (
                "Cliente corrigio conformidad y reanudo la atencion."
                if correction else "Cliente dio conformidad y cerro el ticket."
                if conform else "Cliente no conforme; ticket devuelto a atencion."
            )
            if clean_reason:
                description = f"{description} Motivo: {clean_reason}"
            self.uow.add_history(ticket.id, command.actor.id, event, description, old_status, new_status.value)
            if not conform:
                self.uow.add_notification(
                    ticket.assigned_technician_id, event, "Ticket requiere nueva atencion",
                    f"El cliente no esta conforme con la solucion del ticket {ticket.codigo}.", ticket.id,
                )
            else:
                for recipient_id in customer_recipients(self.uow, ticket):
                    self.uow.add_notification(recipient_id, "TICKET_CERRADO", "Ticket cerrado", f"El ticket {ticket.codigo} fue cerrado con conformidad.", ticket.id)
                if ticket.assigned_technician_id is not None:
                    self.uow.add_notification(ticket.assigned_technician_id, "TICKET_CERRADO", "Ticket cerrado", f"El cliente dio conformidad al ticket {ticket.codigo}.", ticket.id)
            return ticket.id

        return run_transaction(self.uow, changes)
