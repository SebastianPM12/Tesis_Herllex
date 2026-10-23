import asyncio
import logging

from app.application.tickets.close_expired import CloseExpiredResolvedTickets
from app.infrastructure.time import utc_now
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork

logger = logging.getLogger("herlles.auto_close")


def run_auto_close_once() -> int:
    with SessionLocal() as db:
        return CloseExpiredResolvedTickets(SqlAlchemyTicketUnitOfWork(db), utc_now).execute()


async def auto_close_loop() -> None:
    while True:
        try:
            closed = await asyncio.to_thread(run_auto_close_once)
            if closed:
                logger.info("Tickets cerrados automaticamente: %s", closed)
        except Exception:
            logger.exception("Fallo el cierre automatico; se reintentara en la siguiente ejecucion")
        await asyncio.sleep(3600)
