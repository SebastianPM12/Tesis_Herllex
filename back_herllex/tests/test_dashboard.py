from datetime import datetime, timedelta

from sqlalchemy import select

from conftest import TestingSessionLocal, auth_headers
from app.infrastructure.security import get_password_hash
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User


BASE_TIME = datetime(2026, 1, 1, 10, 0, 0)


def get_named_id(db, model, name: str) -> int:
    row = db.scalar(select(model).where(model.nombre == name))
    assert row is not None
    return row.id


def get_user(db, correo: str) -> User:
    user = db.scalar(select(User).where(User.correo == correo))
    assert user is not None
    return user


def get_default_system(db) -> System:
    system = db.scalar(select(System))
    assert system is not None
    return system


def create_extra_user(db, correo: str, role_name: str, cliente_id: int | None = None) -> User:
    role_id = get_named_id(db, Role, role_name)
    user = User(
        cliente_id=cliente_id,
        rol_id=role_id,
        nombres="Usuario",
        apellidos=correo.split("@")[0],
        correo=correo,
        password_hash=get_password_hash("123456"),
        activo=True,
    )
    db.add(user)
    db.flush()
    return user


def create_client_user_with_system(db, correo: str) -> tuple[User, System]:
    client = Client(
        razon_social=f"Empresa {correo}",
        ruc=f"206{len(correo):08d}",
        correo=correo,
        activo=True,
    )
    db.add(client)
    db.flush()
    system = System(nombre=f"Sistema {correo}", activo=True)
    db.add(system)
    db.flush()
    db.add(ClientSystem(cliente_id=client.id, sistema_id=system.id, activo=True))
    db.flush()
    user = create_extra_user(db, correo, "CLIENTE", cliente_id=client.id)
    return user, system


def insert_ticket(
    db,
    *,
    code: str,
    creator: User,
    system: System,
    status: str,
    technician: User | None = None,
    category: str | None = None,
    priority: str | None = None,
    created_at: datetime = BASE_TIME,
    classification_minutes: int | None = None,
    assignment_minutes: int | None = None,
    first_response_minutes: int | None = None,
    resolution_minutes: int | None = None,
) -> Ticket:
    ticket = Ticket(
        codigo=code,
        cliente_id=creator.cliente_id,
        usuario_creador_id=creator.id,
        sistema_id=system.id,
        titulo=f"Ticket {code}",
        descripcion="Ticket de prueba para indicadores.",
        categoria_final_id=get_named_id(db, Category, category) if category else None,
        prioridad_final_id=get_named_id(db, Priority, priority) if priority else None,
        tecnico_asignado_id=technician.id if technician else None,
        estado_id=get_named_id(db, TicketStatus, status),
        fecha_creacion=created_at,
        fecha_clasificacion=created_at + timedelta(minutes=classification_minutes) if classification_minutes is not None else None,
        fecha_asignacion=created_at + timedelta(minutes=assignment_minutes) if assignment_minutes is not None else None,
        fecha_primera_respuesta=created_at + timedelta(minutes=first_response_minutes) if first_response_minutes is not None else None,
        fecha_resolucion=created_at + timedelta(minutes=resolution_minutes) if resolution_minutes is not None else None,
        fecha_actualizacion=created_at,
    )
    db.add(ticket)
    db.flush()
    return ticket


def metrics_as_dict(items: list[dict]) -> dict[str, int]:
    return {item["nombre"]: item["total"] for item in items}


def test_admin_dashboard_calculates_distributions_and_time_averages(client):
    db = TestingSessionLocal()
    try:
        creator = get_user(db, "cliente@demo.com")
        technician = get_user(db, "tecnico@herlles.com")
        system = get_default_system(db)
        insert_ticket(
            db,
            code="DASH-001",
            creator=creator,
            system=system,
            technician=technician,
            status="RESUELTO",
            category="ERROR",
            priority="CRITICA",
            classification_minutes=10,
            assignment_minutes=10,
            first_response_minutes=30,
            resolution_minutes=120,
        )
        insert_ticket(
            db,
            code="DASH-002",
            creator=creator,
            system=system,
            technician=technician,
            status="ASIGNADO",
            category="CONSULTA",
            priority="ALTA",
            classification_minutes=20,
            assignment_minutes=20,
        )
        insert_ticket(
            db,
            code="DASH-003",
            creator=creator,
            system=system,
            status="PENDIENTE",
            first_response_minutes=-5,
        )
        db.commit()
    finally:
        db.close()

    response = client.get("/api/dashboard/admin", headers=auth_headers(client, "admin@herlles.com"))

    assert response.status_code == 200
    body = response.json()
    assert body["totalTickets"] == 3
    assert body["pendientes"] == 1
    assert body["asignados"] == 1
    assert body["resueltos"] == 1
    assert body["criticos"] == 0
    assert body["altaOCritica"] == 1
    assert sum(item["total"] for item in body["ticketsPorEstado"]) == body["totalTickets"]

    by_category = metrics_as_dict(body["ticketsPorCategoria"])
    assert by_category["ERROR"] == 1
    assert by_category["CONSULTA"] == 1
    assert by_category["SIN CLASIFICAR"] == 1

    by_priority = metrics_as_dict(body["ticketsPorPrioridad"])
    assert by_priority["CRITICA"] == 1
    assert by_priority["ALTA"] == 1
    assert by_priority["SIN DEFINIR"] == 1

    assert body["tiempoPromedioClasificacion"] == {
        "promedioMinutos": 15.0,
        "muestras": 2,
        "descartadosInconsistentes": 0,
    }
    assert body["tiempoPromedioAsignacion"] == {
        "promedioMinutos": 15.0,
        "muestras": 2,
        "descartadosInconsistentes": 0,
    }
    assert "tiempoPromedioPrimeraRespuesta" not in body
    assert body["tiempoPromedioResolucion"] == {
        "promedioMinutos": 120.0,
        "muestras": 1,
        "descartadosInconsistentes": 0,
    }
    assert body["mlCategoriaAccuracyPreparado"] is False


def test_dashboard_scope_is_enforced_by_current_user_and_role(client):
    db = TestingSessionLocal()
    try:
        client_a = get_user(db, "cliente@demo.com")
        tech_a = get_user(db, "tecnico@herlles.com")
        system_a = get_default_system(db)
        tech_b = create_extra_user(db, "tecnico.b@herlles.com", "TECNICO")
        client_b, system_b = create_client_user_with_system(db, "cliente.b@demo.com")
        insert_ticket(
            db,
            code="SCOPE-001",
            creator=client_a,
            system=system_a,
            technician=tech_a,
            status="ASIGNADO",
            priority="ALTA",
            assignment_minutes=10,
        )
        insert_ticket(
            db,
            code="SCOPE-002",
            creator=client_b,
            system=system_b,
            technician=tech_b,
            status="EN_PROCESO",
            priority="CRITICA",
            assignment_minutes=20,
        )
        insert_ticket(
            db,
            code="SCOPE-003",
            creator=client_a,
            system=system_a,
            status="PENDIENTE",
        )
        db.commit()
        client_b_id = client_b.id
    finally:
        db.close()

    admin_response = client.get("/api/dashboard/admin", headers=auth_headers(client, "admin@herlles.com"))
    tech_a_response = client.get("/api/dashboard/tecnico", headers=auth_headers(client, "tecnico@herlles.com"))
    tech_b_response = client.get("/api/dashboard/tecnico", headers=auth_headers(client, "tecnico.b@herlles.com"))
    client_a_response = client.get(
        f"/api/dashboard/cliente?usuario_id={client_b_id}",
        headers=auth_headers(client, "cliente@demo.com"),
    )
    client_b_response = client.get("/api/dashboard/cliente", headers=auth_headers(client, "cliente.b@demo.com"))

    assert admin_response.status_code == 200
    assert admin_response.json()["totalTickets"] == 3

    assert tech_a_response.status_code == 200
    assert tech_a_response.json()["totalTickets"] == 1
    assert tech_a_response.json()["ticketsAsignados"] == 1
    assert {ticket["codigo"] for ticket in tech_a_response.json()["ticketsRecientes"]} == {"SCOPE-001"}

    assert tech_b_response.status_code == 200
    assert tech_b_response.json()["totalTickets"] == 1
    assert {ticket["codigo"] for ticket in tech_b_response.json()["ticketsRecientes"]} == {"SCOPE-002"}

    assert client_a_response.status_code == 200
    assert client_a_response.json()["totalTickets"] == 2
    assert {ticket["codigo"] for ticket in client_a_response.json()["ticketsRecientes"]} == {"SCOPE-003", "SCOPE-001"}

    assert client_b_response.status_code == 200
    assert client_b_response.json()["totalTickets"] == 1
    assert {ticket["codigo"] for ticket in client_b_response.json()["ticketsRecientes"]} == {"SCOPE-002"}


def test_dashboard_role_routes_reject_wrong_roles(client):
    assert client.get("/api/dashboard/admin", headers=auth_headers(client, "cliente@demo.com")).status_code == 403
    assert client.get("/api/dashboard/tecnico", headers=auth_headers(client, "admin@herlles.com")).status_code == 403
    assert client.get("/api/dashboard/cliente", headers=auth_headers(client, "tecnico@herlles.com")).status_code == 403


def test_supervisor_dashboard_has_global_ticket_scope(client):
    response = client.get(
        "/api/dashboard/supervisor",
        headers=auth_headers(client, "supervisor@herlles.com"),
    )

    assert response.status_code == 200
    assert response.json()["mlCategoriaAccuracyPreparado"] is False
    assert "tiempoPromedioPrimeraRespuesta" not in response.json()
