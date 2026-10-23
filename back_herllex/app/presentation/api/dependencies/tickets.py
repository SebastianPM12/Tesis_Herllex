from fastapi import Depends
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork


def get_ticket_uow(db: Session = Depends(get_db)) -> SqlAlchemyTicketUnitOfWork:
    return SqlAlchemyTicketUnitOfWork(db)
