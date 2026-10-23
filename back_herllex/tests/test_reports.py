from datetime import date, datetime, timedelta

from sqlalchemy import select

from app.infrastructure.security import get_password_hash
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User
from conftest import TestingSessionLocal, auth_headers, get_first_system, get_id_by_email


def create_ticket(client, title: str = "Ticket para reportes") -> dict:
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={"sistema_id": get_first_system(), "titulo": title, "descripcion": "Datos reales del reporte."},
    )
    assert response.status_code == 201
    return response.json()


def create_other_client_ticket() -> int:
    db = TestingSessionLocal()
    try:
        role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
        pending = db.scalar(select(TicketStatus).where(TicketStatus.nombre == "PENDIENTE"))
        assert role is not None and pending is not None
        client_row = Client(razon_social="Empresa reporte B", ruc="20600000888", activo=True)
        system = System(nombre="Sistema reporte B", activo=True)
        db.add_all([client_row, system])
        db.flush()
        db.add(ClientSystem(cliente_id=client_row.id, sistema_id=system.id, activo=True))
        user = User(
            cliente_id=client_row.id,
            rol_id=role.id,
            nombres="Cliente",
            apellidos="Reporte B",
            correo="reporte.b@demo.com",
            password_hash=get_password_hash("123456"),
            activo=True,
        )
        db.add(user)
        db.flush()
        ticket = Ticket(
            codigo="REPORT-B-001",
            cliente_id=client_row.id,
            usuario_creador_id=user.id,
            sistema_id=system.id,
            titulo="Ticket de otra empresa",
            descripcion="No debe aparecer en el alcance cliente A.",
            estado_id=pending.id,
            fecha_creacion=datetime(2026, 9, 15, 10, 0),
            fecha_actualizacion=datetime(2026, 9, 15, 10, 0),
        )
        db.add(ticket)
        db.commit()
        return ticket.id
    finally:
        db.close()


def test_report_empty_state_is_well_formed(client):
    response = client.get("/api/reportes", headers=auth_headers(client, "admin@herlles.com"))
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 0
    assert body["items"] == []
    assert body["resumen"]["tiempoPromedioResolucion"]["promedioMinutos"] is None


def test_reports_enforce_role_scope_and_pagination(client):
    first = create_ticket(client, "Primer ticket reporte")
    create_ticket(client, "Segundo ticket reporte")
    create_other_client_ticket()
    technician_id = get_id_by_email("tecnico@herlles.com")
    assert client.patch(
        f"/api/tickets/{first['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    ).status_code == 200

    admin = client.get("/api/reportes?page_size=2", headers=auth_headers(client, "admin@herlles.com"))
    customer = client.get("/api/reportes", headers=auth_headers(client, "cliente@demo.com"))
    technician = client.get("/api/reportes", headers=auth_headers(client, "tecnico@herlles.com"))
    supervisor = client.get("/api/reportes", headers=auth_headers(client, "supervisor@herlles.com"))

    assert admin.status_code == 200
    assert admin.json()["total"] == 3
    assert len(admin.json()["items"]) == 2
    assert admin.json()["pages"] == 2
    assert customer.json()["total"] == 2
    assert technician.json()["total"] == 1
    assert supervisor.json()["total"] == 3

    assert client.get("/api/reportes?cliente_id=999", headers=auth_headers(client, "cliente@demo.com")).status_code == 403
    assert client.get("/api/reportes?tecnico_id=999", headers=auth_headers(client, "tecnico@herlles.com")).status_code == 403
    assert client.get("/api/reportes?cliente_id=999", headers=auth_headers(client, "supervisor@herlles.com")).status_code == 403


def test_report_filters_and_resolution_time_use_consistent_rows(client):
    ticket = create_ticket(client)
    db = TestingSessionLocal()
    try:
        row = db.get(Ticket, ticket["id"])
        assert row is not None
        row.fecha_creacion = datetime(2026, 9, 10, 8, 0)
        row.fecha_resolucion = row.fecha_creacion + timedelta(hours=2)
        resolved = db.scalar(select(TicketStatus).where(TicketStatus.nombre == "RESUELTO"))
        category = db.scalar(select(Category).where(Category.nombre == "ERROR"))
        priority = db.scalar(select(Priority).where(Priority.nombre == "ALTA"))
        technician_id = get_id_by_email("tecnico@herlles.com")
        assert resolved is not None and category is not None and priority is not None
        row.estado_id = resolved.id
        row.categoria_final_id = category.id
        row.prioridad_final_id = priority.id
        row.tecnico_asignado_id = technician_id
        db.commit()
        status_id = resolved.id
        system_id = row.sistema_id
        client_id = row.cliente_id
        category_id = category.id
        priority_id = priority.id
    finally:
        db.close()

    response = client.get(
        "/api/reportes",
        headers=auth_headers(client, "admin@herlles.com"),
        params={
            "date_from": date(2026, 9, 10).isoformat(),
            "date_to": date(2026, 9, 10).isoformat(),
            "estado_id": status_id,
            "sistema_id": system_id,
            "categoria_id": category_id,
            "prioridad_id": priority_id,
            "cliente_id": client_id,
            "tecnico_id": technician_id,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["resumen"]["ticketsResueltos"] == 1
    assert body["resumen"]["tiempoPromedioResolucion"] == {
        "promedioMinutos": 120.0,
        "muestras": 1,
        "descartadosInconsistentes": 0,
    }

    invalid_range = client.get(
        "/api/reportes?date_from=2026-09-11&date_to=2026-09-10",
        headers=auth_headers(client, "admin@herlles.com"),
    )
    assert invalid_range.status_code == 422

    supervisor_filter = client.get(
        f"/api/reportes?tecnico_id={technician_id}&prioridad_id={priority_id}",
        headers=auth_headers(client, "supervisor@herlles.com"),
    )
    assert supervisor_filter.status_code == 200
    assert supervisor_filter.json()["total"] == 1


def test_resolution_time_excludes_missing_and_flags_inconsistent_timestamps(client):
    valid = create_ticket(client, "Resolucion valida")
    missing = create_ticket(client, "Resolucion sin fecha")
    inconsistent = create_ticket(client, "Resolucion inconsistente")
    db = TestingSessionLocal()
    try:
        resolved = db.scalar(select(TicketStatus).where(TicketStatus.nombre == "RESUELTO"))
        assert resolved is not None
        valid_row = db.get(Ticket, valid["id"])
        missing_row = db.get(Ticket, missing["id"])
        inconsistent_row = db.get(Ticket, inconsistent["id"])
        assert valid_row and missing_row and inconsistent_row
        base = datetime(2026, 9, 20, 8, 0)
        valid_row.estado_id = resolved.id
        valid_row.fecha_creacion = base
        valid_row.fecha_resolucion = base + timedelta(minutes=90)
        missing_row.estado_id = resolved.id
        missing_row.fecha_creacion = base
        missing_row.fecha_resolucion = None
        inconsistent_row.estado_id = resolved.id
        inconsistent_row.fecha_creacion = base
        inconsistent_row.fecha_resolucion = base - timedelta(minutes=5)
        db.commit()
    finally:
        db.close()

    response = client.get("/api/reportes", headers=auth_headers(client, "admin@herlles.com"))
    metric = response.json()["resumen"]["tiempoPromedioResolucion"]
    assert metric == {"promedioMinutos": 90.0, "muestras": 1, "descartadosInconsistentes": 1}
