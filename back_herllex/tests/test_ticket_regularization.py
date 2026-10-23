from datetime import datetime

import pytest
from sqlalchemy import func, select

from app.application.tickets.regularize_pending_assignment import RegularizePendingAssignment
from app.domain.exceptions import DomainValidationError
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork
from conftest import TestingSessionLocal, auth_headers, get_first_system, get_id_by_email


def _create_pending(client) -> int:
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={"sistema_id": get_first_system(), "titulo": "Ticket historico", "descripcion": "Caso heredado."},
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_regularization_preserves_assignment_and_adds_one_system_audit_event(client):
    ticket_id = _create_pending(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    original_assigned_at = datetime(2026, 9, 1, 12, 0)
    with TestingSessionLocal() as db:
        ticket = db.get(Ticket, ticket_id)
        ticket.tecnico_asignado_id = technician_id
        ticket.fecha_asignacion = original_assigned_at
        db.commit()
        notifications_before = db.scalar(select(func.count(Notification.id)).where(Notification.ticket_id == ticket_id))

        use_case = RegularizePendingAssignment(SqlAlchemyTicketUnitOfWork(db), lambda: datetime(2026, 10, 20, 12, 0))
        assert use_case.execute(ticket_id) == ticket_id
        assert use_case.execute(ticket_id) == ticket_id
        db.refresh(ticket)
        assert ticket.estado.nombre == "ASIGNADO"
        assert ticket.tecnico_asignado_id == technician_id
        assert ticket.fecha_asignacion == original_assigned_at
        events = db.scalars(select(TicketHistory).where(TicketHistory.ticket_id == ticket_id).order_by(TicketHistory.id)).all()
        assert len(events) == 2
        assert events[-1].tipo_evento == "CAMBIO_ESTADO"
        assert events[-1].usuario_id is None
        assert (events[-1].valor_anterior, events[-1].valor_nuevo) == ("PENDIENTE", "ASIGNADO")
        assert db.scalar(select(func.count(Notification.id)).where(Notification.ticket_id == ticket_id)) == notifications_before


def test_regularization_rejects_pending_ticket_without_technician(client):
    ticket_id = _create_pending(client)
    with TestingSessionLocal() as db:
        use_case = RegularizePendingAssignment(SqlAlchemyTicketUnitOfWork(db), lambda: datetime(2026, 10, 20, 12, 0))
        with pytest.raises(DomainValidationError):
            use_case.execute(ticket_id)
        assert db.get(Ticket, ticket_id).estado.nombre == "PENDIENTE"
        assert db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket_id)) == 1
