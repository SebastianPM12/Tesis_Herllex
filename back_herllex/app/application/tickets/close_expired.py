from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.common import customer_recipients, run_transaction
from app.domain.tickets.deadlines import after_business_days
from app.domain.tickets.enums import TicketStatusName


class CloseExpiredResolvedTickets:
    def __init__(self, uow: TicketUnitOfWork, now) -> None:
        self.uow = uow
        self.now = now

    def execute(self) -> int:
        closed = 0
        for ticket_id in self.uow.resolved_ticket_ids():
            def close_one() -> bool:
                ticket = self.uow.get_ticket_for_update(ticket_id)
                now = self.now()
                if ticket is None or ticket.status is not TicketStatusName.RESUELTO or ticket.resolved_at is None:
                    return False
                if now < after_business_days(ticket.resolved_at, 7):
                    return False
                self.uow.add_decision(ticket.id, None, "CIERRE_AUTOMATICO", None, now)
                self.uow.change_status(ticket.id, TicketStatusName.CERRADO.value, now)
                self.uow.add_history(ticket.id, None, "CIERRE_AUTOMATICO", "Ticket cerrado automaticamente tras siete dias habiles sin respuesta.", "RESUELTO", "CERRADO")
                title = "Cierre automático de ticket"
                message = f"El ticket {ticket.codigo} se cerró automáticamente porque venció el plazo de respuesta."
                for recipient_id in customer_recipients(self.uow, ticket):
                    self.uow.add_notification(recipient_id, "CIERRE_AUTOMATICO", title, message, ticket.id)
                if ticket.assigned_technician_id is not None:
                    self.uow.add_notification(ticket.assigned_technician_id, "CIERRE_AUTOMATICO", title, message, ticket.id)
                return True

            if run_transaction(self.uow, close_one):
                closed += 1
        return closed
