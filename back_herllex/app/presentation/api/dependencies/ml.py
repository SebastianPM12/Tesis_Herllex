from fastapi import Depends
from sqlalchemy.orm import Session

from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.create_managed_ticket import CreateManagedTicket
from app.infrastructure.ml.joblib_predictor import JoblibTicketPredictor
from app.infrastructure.tickets.automatic_ticket import SqlAlchemyAutomaticTicketAdapter
from app.infrastructure.time import utc_now
from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.tickets import get_ticket_uow


def get_ticket_predictor() -> JoblibTicketPredictor:
    return JoblibTicketPredictor()


def get_managed_ticket_creator(
    db: Session = Depends(get_db),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
    predictor: JoblibTicketPredictor = Depends(get_ticket_predictor),
) -> CreateManagedTicket:
    return CreateManagedTicket(uow, SqlAlchemyAutomaticTicketAdapter(db), predictor, utc_now)
