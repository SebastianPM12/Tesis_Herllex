from datetime import datetime, timedelta

from sqlalchemy import func, select

from app.application.tickets.close_expired import CloseExpiredResolvedTickets
from app.domain.tickets.deadlines import after_business_days
from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_decision import TicketDecision
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.models.user import User
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.role import Role
from app.infrastructure.security import get_password_hash
from conftest import TestingSessionLocal


def headers(client, email: str) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"correo": email, "contrasena": "123456"})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def create_resolved(client) -> tuple[int, dict[str, str], dict[str, str]]:
    customer = headers(client, "cliente@demo.com")
    supervisor = headers(client, "supervisor@herlles.com")
    technician = headers(client, "tecnico@herlles.com")
    with TestingSessionLocal() as db:
        from app.infrastructure.database.models.system import System
        system_id = db.scalar(select(System.id))
        tech_id = db.scalar(select(User.id).where(User.correo == "tecnico@herlles.com"))
    created = client.post("/api/tickets", headers=customer, json={"sistema_id": system_id, "titulo": "Prueba conformidad", "descripcion": "Incidencia reproducible"})
    assert created.status_code == 201
    ticket_id = created.json()["id"]
    assigned = client.patch(f"/api/tickets/{ticket_id}/asignacion", headers=supervisor, json={"tecnico_asignado_id": tech_id})
    assert assigned.status_code == 200 and assigned.json()["estado"] == "ASIGNADO"
    started = client.patch(f"/api/tickets/{ticket_id}/estado", headers=technician, json={"estado": "EN_PROCESO"})
    assert started.status_code == 200 and started.json()["estado"] == "EN_PROCESO"
    resolved = client.patch(f"/api/tickets/{ticket_id}/estado", headers=technician, json={"estado": "RESUELTO", "solucion": "Ajuste aplicado y validado."})
    assert resolved.status_code == 200 and resolved.json()["estado"] == "RESUELTO"
    return ticket_id, customer, technician


def test_conformity_and_correction_keep_audit_and_current_dates(client):
    ticket_id, customer, technician = create_resolved(client)
    closed = client.post(f"/api/tickets/{ticket_id}/conformidad", headers=customer)
    assert closed.status_code == 200
    assert closed.json()["estado"] == "CERRADO"
    assert closed.json()["conformidad_corregible_hasta"] is not None
    assert closed.json()["fecha_cierre"] is not None
    tech_notices = client.get("/api/notificaciones", headers=technician).json()
    assert any(item["tipo"] == "TICKET_CERRADO" and item["ticket_id"] == ticket_id for item in tech_notices)
    corrected = client.post(f"/api/tickets/{ticket_id}/corregir-conformidad", headers=customer, json={"motivo": "El problema persiste"})
    assert corrected.status_code == 200
    assert corrected.json()["estado"] == "EN_PROCESO"
    assert corrected.json()["fecha_resolucion"] is None
    assert corrected.json()["fecha_cierre"] is None
    assert corrected.json()["tecnico_asignado_id"] is not None
    with TestingSessionLocal() as db:
        decisions = db.scalars(select(TicketDecision).where(TicketDecision.ticket_id == ticket_id).order_by(TicketDecision.id)).all()
        assert [item.decision for item in decisions] == ["CONFORME", "NO_CONFORME"]
        assert decisions[1].motivo == "El problema persiste"
        events = db.scalars(select(TicketHistory.tipo_evento).where(TicketHistory.ticket_id == ticket_id)).all()
        assert events.count("TICKET_CERRADO") == 1
        assert events.count("CONFORMIDAD_CORREGIDA") == 1


def test_nonconformity_requires_reason_and_keeps_technician(client):
    ticket_id, customer, _ = create_resolved(client)
    assert client.post(f"/api/tickets/{ticket_id}/no-conformidad", headers=customer, json={"motivo": "   "}).status_code == 422
    response = client.post(f"/api/tickets/{ticket_id}/no-conformidad", headers=customer, json={"motivo": "Sigue fallando"})
    assert response.status_code == 200
    assert response.json()["estado"] == "EN_PROCESO"
    assert response.json()["tecnico_asignado_id"] is not None
    assert response.json()["fecha_resolucion"] is None


def test_other_company_cannot_read_or_validate_ticket(client):
    ticket_id, _, _ = create_resolved(client)
    with TestingSessionLocal() as db:
        role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
        company = Client(razon_social="Empresa externa", ruc="20600000002", activo=True)
        db.add(company)
        db.flush()
        db.add(User(cliente_id=company.id, rol_id=role.id, nombres="Cliente", apellidos="Externo", correo="externo@demo.com", password_hash=get_password_hash("123456"), activo=True))
        db.commit()
    outsider = headers(client, "externo@demo.com")
    assert client.get(f"/api/tickets/{ticket_id}", headers=outsider).status_code == 403
    assert client.post(f"/api/tickets/{ticket_id}/conformidad", headers=outsider).status_code == 403
    assert client.post(f"/api/tickets/{ticket_id}/no-conformidad", headers=outsider, json={"motivo": "Prueba"}).status_code == 403


def test_correction_expires_and_automatic_close_is_not_correctable(client):
    ticket_id, customer, _ = create_resolved(client)
    assert client.post(f"/api/tickets/{ticket_id}/conformidad", headers=customer).status_code == 200
    with TestingSessionLocal() as db:
        decision = db.scalar(select(TicketDecision).where(TicketDecision.ticket_id == ticket_id))
        ticket = db.get(Ticket, ticket_id)
        decision.fecha -= timedelta(hours=25)
        ticket.fecha_cierre = decision.fecha
        db.commit()
    expired = client.post(f"/api/tickets/{ticket_id}/corregir-conformidad", headers=customer, json={"motivo": "Error"})
    assert expired.status_code == 409
    assert "24 horas" in expired.json()["detail"]


def test_exceptional_change_only_for_supervisor_and_admin(client):
    ticket_id, customer, technician = create_resolved(client)
    url = f"/api/tickets/{ticket_id}/estado-excepcional"
    assert client.post(url, headers=customer, json={"estado": "EN_PROCESO"}).status_code == 403
    assert client.post(url, headers=technician, json={"estado": "EN_PROCESO"}).status_code == 403
    supervisor = headers(client, "supervisor@herlles.com")
    changed = client.post(url, headers=supervisor, json={"estado": "EN_PROCESO"})
    assert changed.status_code == 200
    assert changed.json()["fecha_resolucion"] is None
    admin = headers(client, "admin@herlles.com")
    back = client.post(url, headers=admin, json={"estado": "RESUELTO"})
    assert back.status_code == 200
    with TestingSessionLocal() as db:
        count = db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket_id, TicketHistory.tipo_evento == "CAMBIO_ESTADO_EXCEPCIONAL"))
        assert count == 2


def test_admin_can_create_for_associated_client_and_customer_can_read(client):
    admin = headers(client, "admin@herlles.com")
    customer = headers(client, "cliente@demo.com")
    with TestingSessionLocal() as db:
        from app.infrastructure.database.models.client import Client
        from app.infrastructure.database.models.system import System
        company_id = db.scalar(select(Client.id))
        system_id = db.scalar(select(System.id))
    payload = {"cliente_id": company_id, "sistema_id": system_id, "titulo": "Ticket administrador", "descripcion": "Reportado por llamada"}
    created = client.post("/api/tickets", headers=admin, json=payload)
    assert created.status_code == 201
    assert created.json()["cliente_id"] == company_id
    assert client.get(f"/api/tickets/{created.json()['id']}", headers=customer).status_code == 200
    listed = client.get("/api/tickets", headers=customer)
    assert listed.status_code == 200 and any(item["id"] == created.json()["id"] for item in listed.json()["items"])
    dashboard = client.get("/api/dashboard/cliente", headers=customer)
    assert dashboard.status_code == 200 and dashboard.json()["totalTickets"] == 1
    report = client.get("/api/reportes", headers=customer)
    assert report.status_code == 200 and report.json()["total"] == 1
    with TestingSessionLocal() as db:
        tech_id = db.scalar(select(User.id).where(User.correo == "tecnico@herlles.com"))
    supervisor = headers(client, "supervisor@herlles.com")
    technician = headers(client, "tecnico@herlles.com")
    assert client.patch(f"/api/tickets/{created.json()['id']}/asignacion", headers=supervisor, json={"tecnico_asignado_id": tech_id}).status_code == 200
    assert client.patch(f"/api/tickets/{created.json()['id']}/estado", headers=technician, json={"estado": "EN_PROCESO"}).status_code == 200
    assert client.patch(f"/api/tickets/{created.json()['id']}/estado", headers=technician, json={"estado": "RESUELTO", "solucion": "Se corrigio el incidente."}).status_code == 200
    notices = client.get("/api/notificaciones", headers=customer).json()
    assert any(item["tipo"] == "TICKET_RESUELTO" and item["ticket_id"] == created.json()["id"] for item in notices)
    assert client.post(f"/api/tickets/{created.json()['id']}/conformidad", headers=customer).status_code == 200
    payload["cliente_id"] = company_id + 9999
    assert client.post("/api/tickets", headers=admin, json=payload).status_code == 404
    payload["cliente_id"] = company_id
    with TestingSessionLocal() as db:
        other_system = System(nombre="Producto no asociado", activo=True)
        db.add(other_system)
        db.commit()
        db.refresh(other_system)
        payload["sistema_id"] = other_system.id
    assert client.post("/api/tickets", headers=admin, json=payload).status_code == 404
    assert client.post("/api/tickets", headers=customer, json=payload).status_code == 422


def test_auto_close_uses_weekdays_and_is_idempotent(client):
    ticket_id, customer, _ = create_resolved(client)
    friday = datetime(2026, 10, 2, 12, 0)
    assert after_business_days(friday, 7) == datetime(2026, 10, 13, 12, 0)
    with TestingSessionLocal() as db:
        ticket = db.get(Ticket, ticket_id)
        ticket.fecha_resolucion = friday
        db.commit()
        use_case = CloseExpiredResolvedTickets(SqlAlchemyTicketUnitOfWork(db), lambda: datetime(2026, 10, 13, 11, 59))
        assert use_case.execute() == 0
        use_case = CloseExpiredResolvedTickets(SqlAlchemyTicketUnitOfWork(db), lambda: datetime(2026, 10, 13, 12, 0))
        assert use_case.execute() == 1
        assert use_case.execute() == 0
        decisions = db.scalars(select(TicketDecision).where(TicketDecision.ticket_id == ticket_id)).all()
        assert [item.decision for item in decisions] == ["CIERRE_AUTOMATICO"]
    closed = client.get(f"/api/tickets/{ticket_id}", headers=customer).json()
    assert closed["estado"] == "CERRADO"
    assert closed["conformidad_corregible_hasta"] is None
    assert client.post(f"/api/tickets/{ticket_id}/corregir-conformidad", headers=customer, json={"motivo": "No"}).status_code == 409
