from sqlalchemy import select

from app.infrastructure.security import get_password_hash
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.user import User
from conftest import TestingSessionLocal, auth_headers, get_first_system, get_id_by_email


def create_ticket(client):
    system_id = get_first_system()
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "titulo": "Ticket supervisado",
            "descripcion": "Caso para validar permisos del supervisor.",
        },
    )
    assert response.status_code == 201
    return response.json()


def test_supervisor_assigns_classifies_and_prioritizes_with_audit(client):
    ticket = create_ticket(client)
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")
    technician_id = get_id_by_email("tecnico@herlles.com")
    categories = client.get("/api/catalogos/categorias", headers=supervisor_headers).json()
    priorities = client.get("/api/catalogos/prioridades", headers=supervisor_headers).json()
    improvement = next(item for item in categories if item["nombre"] == "MEJORA")
    high = next(item for item in priorities if item["nombre"] == "ALTA")

    assigned = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=supervisor_headers,
        json={"tecnico_asignado_id": technician_id},
    )
    assert assigned.status_code == 200

    classified = client.patch(
        f"/api/tickets/{ticket['id']}/clasificacion",
        headers=supervisor_headers,
        json={"categoria_final_id": improvement["id"]},
    )
    assert classified.status_code == 200
    assert classified.json()["categoria_final"] == "MEJORA"

    prioritized = client.patch(
        f"/api/tickets/{ticket['id']}/prioridad",
        headers=supervisor_headers,
        json={"prioridad_final_id": high["id"]},
    )
    assert prioritized.status_code == 200
    body = prioritized.json()
    assert body["prioridad_final"] == "ALTA"
    supervisor_events = [
        item for item in body["historial"]
        if item["usuario"] == "Sofia Supervisora"
    ]
    assert {item["tipo_evento"] for item in supervisor_events} == {
        "ASIGNACION_TECNICO",
        "CAMBIO_ESTADO",
        "CLASIFICACION_VALIDADA",
        "CAMBIO_PRIORIDAD",
    }


def test_supervisor_can_read_all_but_cannot_administer_or_change_status(client):
    ticket = create_ticket(client)
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")

    assert client.get("/api/tickets", headers=supervisor_headers).status_code == 200
    assert client.get(f"/api/tickets/{ticket['id']}", headers=supervisor_headers).status_code == 200
    assert client.get(f"/api/tickets/{ticket['id']}/mensajes", headers=supervisor_headers).status_code == 404
    assert client.get(f"/api/tickets/{ticket['id']}/historial", headers=supervisor_headers).status_code == 200
    assert client.get("/api/dashboard/supervisor", headers=supervisor_headers).status_code == 200
    assert client.get("/api/reportes", headers=supervisor_headers).status_code == 200
    assert client.get("/api/usuarios/tecnicos", headers=supervisor_headers).status_code == 200
    assert client.get("/api/clientes", headers=supervisor_headers).status_code == 403
    assert client.get("/api/usuarios", headers=supervisor_headers).status_code == 403
    assert client.post(
        "/api/sistemas",
        headers=supervisor_headers,
        json={"nombre": "No autorizado", "activo": True},
    ).status_code == 403
    assert client.post(
        "/api/cliente-sistemas",
        headers=supervisor_headers,
        json={"cliente_id": ticket["cliente_id"], "sistema_id": ticket["sistema_id"], "activo": True},
    ).status_code == 403
    assert client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=supervisor_headers,
        json={"mensaje": "El supervisor no debe escribir."},
    ).status_code == 404
    assert client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=supervisor_headers,
        json={"estado": "EN_PROCESO"},
    ).status_code == 409


def test_technician_can_no_longer_change_category(client):
    ticket = create_ticket(client)
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")
    technician_headers = auth_headers(client, "tecnico@herlles.com")
    technician_id = get_id_by_email("tecnico@herlles.com")
    category = client.get("/api/catalogos/categorias", headers=technician_headers).json()[0]
    client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=supervisor_headers,
        json={"tecnico_asignado_id": technician_id},
    )

    response = client.patch(
        f"/api/tickets/{ticket['id']}/clasificacion",
        headers=technician_headers,
        json={"categoria_final_id": category["id"]},
    )
    assert response.status_code == 403


def test_another_client_cannot_confirm_ticket_closure(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")
    technician_headers = auth_headers(client, "tecnico@herlles.com")

    db = TestingSessionLocal()
    try:
        client_role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
        owner = db.scalar(select(User).where(User.correo == "cliente@demo.com"))
        other = User(
            cliente_id=owner.cliente_id,
            rol_id=client_role.id,
            nombres="Otro",
            apellidos="Cliente",
            correo="otro.cliente@demo.com",
            password_hash=get_password_hash("123456"),
            activo=True,
        )
        db.add(other)
        db.commit()
    finally:
        db.close()

    client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=supervisor_headers,
        json={"tecnico_asignado_id": technician_id},
    )
    client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=technician_headers,
        json={"estado": "EN_PROCESO"},
    )
    client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=technician_headers,
        json={"estado": "RESUELTO", "solucion": "Solucion validada."},
    )

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=auth_headers(client, "otro.cliente@demo.com"),
        json={"estado": "CERRADO"},
    )
    assert response.status_code == 403
