from collections.abc import Sequence

from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import TicketActorCommand
from app.application.tickets.common import required_ticket
from app.domain.exceptions import DomainValidationError
from app.domain.tickets.entities import MlReviewSnapshot
from app.domain.tickets.policies import ensure_can_supervise_ticket


class ListMlReviews:
    def __init__(self, uow: TicketUnitOfWork) -> None:
        self.uow = uow

    def execute(self, command: TicketActorCommand) -> Sequence[MlReviewSnapshot]:
        ensure_can_supervise_ticket(command.actor.role)
        ticket = required_ticket(self.uow, command.ticket_id)
        if not self.uow.has_ml_prediction(ticket.id):
            raise DomainValidationError("Este ticket no tiene una prediccion ML para revisar.")
        return self.uow.list_ml_reviews(ticket.id)
