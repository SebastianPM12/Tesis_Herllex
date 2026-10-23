from datetime import datetime

from sqlalchemy import func, select

from app.application.tickets.change_status import ResolveTicket
from app.application.tickets.close_expired import CloseExpiredResolvedTickets
from app.application.tickets.commands import Actor, ResolveTicketCommand, TicketActorCommand
from app.application.tickets.customer_decision import CustomerDecision
from app.domain.users.roles import RoleName
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User
from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork
from conftest import TestingSessionLocal, auth_headers


def create_in_progress(client):
    customer = auth_headers(client, "cliente@demo.com")
    technician = auth_headers(client, "tecnico@herlles.com")
    supervisor = auth_headers(client, "supervisor@herlles.com")
    with TestingSessionLocal() as db:
        system_id = db.scalar(select(System.id))
        technician_id = db.scalar(select(User.id).where(User.correo == "tecnico@herlles.com"))
    created = client.post(
        "/api/tickets", headers=customer,
        json={"sistema_id": system_id, "titulo": "Ciclo analytics", "descripcion": "Validacion de indicadores."},
    )
    assert created.status_code == 201
    ticket_id = created.json()["id"]
    assert client.patch(f"/api/tickets/{ticket_id}/asignacion", headers=supervisor, json={"tecnico_asignado_id": technician_id}).status_code == 200
    assert client.patch(f"/api/tickets/{ticket_id}/estado", headers=technician, json={"estado": "EN_PROCESO"}).status_code == 200
    return ticket_id, customer, technician, supervisor


def dashboards(client):
    return {
        role: client.get(f"/api/dashboard/{route}", headers=auth_headers(client, email)).json()
        for role, route, email in (
            ("client", "cliente", "cliente@demo.com"),
            ("technician", "tecnico", "tecnico@herlles.com"),
            ("supervisor", "supervisor", "supervisor@herlles.com"),
            ("admin", "admin", "admin@herlles.com"),
        )
    }


def assert_counts(client, *, active: int, in_progress: int, resolved: int, closed: int):
    for role, body in dashboards(client).items():
        assert body["totalTickets"] == 1, role
        assert body["activos"] == active, role
        assert body["enProceso"] == in_progress, role
        assert body["resueltos"] == resolved, role
        assert body["cerrados"] == closed, role
    report = client.get("/api/reportes", headers=auth_headers(client, "admin@herlles.com")).json()
    assert report["total"] == 1
    assert report["resumen"]["ticketsActivos"] == active
    assert report["resumen"]["ticketsResueltos"] == resolved
    assert report["resumen"]["ticketsCerrados"] == closed
    return report


def test_rejection_reresolution_conformity_and_correction_keep_current_counts(client):
    ticket_id, customer, technician, supervisor = create_in_progress(client)
    with TestingSessionLocal() as db:
        critical_id = db.scalar(select(Priority.id).where(Priority.nombre == "CRITICA"))
        closed_id = db.scalar(select(TicketStatus.id).where(TicketStatus.nombre == "CERRADO"))
    assert client.patch(f"/api/tickets/{ticket_id}/prioridad", headers=supervisor, json={"prioridad_final_id": critical_id}).status_code == 200
    resolved = client.patch(f"/api/tickets/{ticket_id}/estado", headers=technician, json={"estado": "RESUELTO", "solucion": "Primera solucion."})
    assert resolved.status_code == 200
    report = assert_counts(client, active=0, in_progress=0, resolved=1, closed=0)
    assert sum(row["creados"] for row in report["evolucion"]) == 1
    assert sum(row["resueltos"] for row in report["evolucion"]) == 1
    assert dashboards(client)["admin"]["criticos"] == 0
    assert dashboards(client)["admin"]["ticketsCriticos"] == []

    rejected = client.post(f"/api/tickets/{ticket_id}/no-conformidad", headers=customer, json={"motivo": "Sigue fallando."})
    assert rejected.status_code == 200
    assert rejected.json()["fecha_resolucion"] is None
    assert_counts(client, active=1, in_progress=1, resolved=0, closed=0)
    admin_dashboard = dashboards(client)["admin"]
    assert admin_dashboard["criticos"] == 1
    assert [item["id"] for item in admin_dashboard["ticketsCriticos"]] == [ticket_id]
    assert admin_dashboard["cargaTecnicos"][0]["totalActivos"] == 1
    assert admin_dashboard["tiempoPromedioResolucion"]["muestras"] == 0

    resolved_again = client.patch(f"/api/tickets/{ticket_id}/estado", headers=technician, json={"estado": "RESUELTO", "solucion": "Segunda solucion."})
    assert resolved_again.status_code == 200
    report = assert_counts(client, active=0, in_progress=0, resolved=1, closed=0)
    assert sum(row["creados"] for row in report["evolucion"]) == 1
    assert sum(row["resueltos"] for row in report["evolucion"]) == 1
    with TestingSessionLocal() as db:
        assert db.scalar(select(func.count(Ticket.id))) == 1
        assert db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket_id, TicketHistory.tipo_evento == "TICKET_RESUELTO")) == 2

    closed = client.post(f"/api/tickets/{ticket_id}/conformidad", headers=customer)
    assert closed.status_code == 200
    assert_counts(client, active=0, in_progress=0, resolved=0, closed=1)
    assert dashboards(client)["admin"]["criticos"] == 0
    assert dashboards(client)["admin"]["ticketsCriticos"] == []

    corrected = client.post(f"/api/tickets/{ticket_id}/corregir-conformidad", headers=customer, json={"motivo": "Confirme por error."})
    assert corrected.status_code == 200
    assert corrected.json()["fecha_resolucion"] is None
    assert corrected.json()["fecha_cierre"] is None
    assert_counts(client, active=1, in_progress=1, resolved=0, closed=0)
    filtered = client.get("/api/reportes", headers=auth_headers(client, "admin@herlles.com"), params={"estado_id": closed_id}).json()
    assert filtered["total"] == 0
    assert filtered["items"] == []
    assert dashboards(client)["admin"]["cargaTecnicos"][0]["totalActivos"] == 1


def test_resolution_metric_uses_current_resolution_after_rejection(client):
    ticket_id, _, _, _ = create_in_progress(client)
    at_10 = datetime(2026, 10, 5, 10, 0)
    with TestingSessionLocal() as db:
        ticket = db.get(Ticket, ticket_id)
        ticket.fecha_creacion = at_10
        db.commit()
        customer = db.scalar(select(User).where(User.correo == "cliente@demo.com"))
        technician = db.scalar(select(User).where(User.correo == "tecnico@herlles.com"))
        customer_command = TicketActorCommand(Actor(customer.id, RoleName.CLIENTE, customer.cliente_id), ticket_id)
        technician_command = ResolveTicketCommand(Actor(technician.id, RoleName.TECNICO, None), ticket_id, "Solucion revisada.")
        uow = SqlAlchemyTicketUnitOfWork(db)
        ResolveTicket(uow, lambda: datetime(2026, 10, 5, 12, 0)).execute(technician_command)
        assert db.get(Ticket, ticket_id).fecha_resolucion == datetime(2026, 10, 5, 12, 0)
        CustomerDecision(uow, lambda: datetime(2026, 10, 5, 13, 0)).execute(customer_command, conform=False, reason="Persiste.")
        assert db.get(Ticket, ticket_id).fecha_resolucion is None
        ResolveTicket(uow, lambda: datetime(2026, 10, 5, 15, 0)).execute(technician_command)
        assert db.get(Ticket, ticket_id).fecha_resolucion == datetime(2026, 10, 5, 15, 0)
    report = client.get("/api/reportes", headers=auth_headers(client, "admin@herlles.com")).json()
    assert report["resumen"]["tiempoPromedioResolucion"] == {
        "promedioMinutos": 300.0, "muestras": 1, "descartadosInconsistentes": 0,
    }


def test_auto_close_changes_status_but_not_resolution_duration(client):
    ticket_id, _, _, _ = create_in_progress(client)
    friday = datetime(2026, 10, 2, 12, 0)
    with TestingSessionLocal() as db:
        ticket = db.get(Ticket, ticket_id)
        ticket.fecha_creacion = datetime(2026, 10, 2, 10, 0)
        db.commit()
        technician = db.scalar(select(User).where(User.correo == "tecnico@herlles.com"))
        command = ResolveTicketCommand(Actor(technician.id, RoleName.TECNICO, None), ticket_id, "Solucion final.")
        uow = SqlAlchemyTicketUnitOfWork(db)
        ResolveTicket(uow, lambda: friday).execute(command)
    before = assert_counts(client, active=0, in_progress=0, resolved=1, closed=0)
    assert before["resumen"]["tiempoPromedioResolucion"]["promedioMinutos"] == 120.0
    with TestingSessionLocal() as db:
        close = CloseExpiredResolvedTickets(SqlAlchemyTicketUnitOfWork(db), lambda: datetime(2026, 10, 13, 12, 0))
        assert close.execute() == 1
        assert close.execute() == 0
        ticket = db.get(Ticket, ticket_id)
        assert ticket.fecha_resolucion == friday
        assert ticket.fecha_cierre == datetime(2026, 10, 13, 12, 0)
    after = assert_counts(client, active=0, in_progress=0, resolved=0, closed=1)
    assert after["resumen"]["tiempoPromedioResolucion"]["promedioMinutos"] == 120.0


def test_stale_resolution_date_on_active_ticket_is_not_a_current_resolution(client):
    ticket_id, _, _, _ = create_in_progress(client)
    with TestingSessionLocal() as db:
        ticket = db.get(Ticket, ticket_id)
        ticket.fecha_creacion = datetime(2026, 10, 5, 10, 0)
        ticket.fecha_resolucion = datetime(2026, 10, 5, 12, 0)
        db.commit()
    dashboard = dashboards(client)["admin"]
    assert dashboard["resueltos"] == 0
    assert dashboard["tiempoPromedioResolucion"]["muestras"] == 0
    assert sum(row["resueltos"] for row in dashboard["evolucion"]) == 0
    report = client.get("/api/reportes", headers=auth_headers(client, "admin@herlles.com")).json()
    assert report["resumen"]["ticketsResueltos"] == 0
    assert report["resumen"]["tiempoPromedioResolucion"]["muestras"] == 0


def test_exceptional_status_change_updates_analytics_and_keeps_audit(client):
    ticket_id, _, technician, supervisor = create_in_progress(client)
    resolved = client.patch(f"/api/tickets/{ticket_id}/estado", headers=technician, json={"estado": "RESUELTO", "solucion": "Revision."})
    assert resolved.status_code == 200
    assert_counts(client, active=0, in_progress=0, resolved=1, closed=0)
    changed = client.post(f"/api/tickets/{ticket_id}/estado-excepcional", headers=supervisor, json={"estado": "EN_PROCESO"})
    assert changed.status_code == 200
    assert changed.json()["fecha_resolucion"] is None
    assert_counts(client, active=1, in_progress=1, resolved=0, closed=0)
    with TestingSessionLocal() as db:
        assert db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket_id, TicketHistory.tipo_evento == "CAMBIO_ESTADO_EXCEPCIONAL")) == 1
