from sqlalchemy import select
from conftest import TestingSessionLocal, auth_headers, get_first_system, get_id_by_email
from app.infrastructure.security import get_password_hash
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User


def create_ticket(client):
    system_id = get_first_system()
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "titulo": "Error al emitir comprobante",
            "descripcion": "El sistema muestra un error al registrar la factura.",
        },
    )
    assert response.status_code == 201
    return response.json()


def create_extra_technician(email: str = "tecnico.extra@herlles.com") -> int:
    db = TestingSessionLocal()
    try:
        role = db.scalar(select(Role).where(Role.nombre == "TECNICO"))
        assert role is not None
        user = User(
            cliente_id=None,
            rol_id=role.id,
            nombres="Tecnico",
            apellidos="Alterno",
            correo=email,
            password_hash=get_password_hash("123456"),
            activo=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user.id
    finally:
        db.close()


def test_client_creates_ticket_with_server_owned_fields(client):
    ticket = create_ticket(client)

    assert ticket["codigo"].startswith("INC-")
    assert ticket["estado"] == "PENDIENTE"
    assert ticket["historial"][0]["tipo_evento"] == "TICKET_CREADO"
    assert ticket["categoria_predicha"] is None
    assert ticket["categoria_final"] is None
    assert "modulo_id" not in ticket
    assert "modulo" not in ticket
    assert ticket["tecnico_sugerido_id"] is None


def test_supervisor_assigns_ticket_to_technician(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")

    response = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "ASIGNADO"
    assert body["tecnico_asignado_id"] == technician_id
    assert any(item["tipo_evento"] == "ASIGNACION_TECNICO" for item in body["historial"])
    assert any(
        item["tipo_evento"] == "CAMBIO_ESTADO"
        and item["valor_anterior"] == "PENDIENTE"
        and item["valor_nuevo"] == "ASIGNADO"
        for item in body["historial"]
    )


def test_repeated_assignment_does_not_duplicate_history_or_notification(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")

    first = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=supervisor_headers,
        json={"tecnico_asignado_id": technician_id},
    )
    second = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=supervisor_headers,
        json={"tecnico_asignado_id": technician_id},
    )

    assert first.status_code == 200
    assert second.status_code == 200
    history = second.json()["historial"]
    assert sum(item["tipo_evento"] == "ASIGNACION_TECNICO" for item in history) == 1
    assert sum(
        item["tipo_evento"] == "CAMBIO_ESTADO"
        and item["valor_anterior"] == "PENDIENTE"
        and item["valor_nuevo"] == "ASIGNADO"
        for item in history
    ) == 1

    notifications = client.get(
        "/api/notificaciones",
        headers=auth_headers(client, "tecnico@herlles.com"),
    ).json()
    assert sum(
        item["tipo"] == "TICKET_ASIGNADO" and item["ticket_id"] == ticket["id"]
        for item in notifications
    ) == 1


def test_backend_rejects_inconsistent_pending_and_assigned_states(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    admin_headers = auth_headers(client, "admin@herlles.com")

    without_technician = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=admin_headers,
        json={"estado": "ASIGNADO"},
    )
    assert without_technician.status_code == 409

    assigned = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )
    assert assigned.status_code == 200

    back_to_pending = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=admin_headers,
        json={"estado": "PENDIENTE"},
    )
    assert back_to_pending.status_code == 409
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=admin_headers).json()
    assert detail["estado"] == "ASIGNADO"
    assert detail["tecnico_asignado_id"] == technician_id


def test_reassignment_keeps_in_progress_state(client):
    ticket = prepare_in_progress_ticket(client)
    alternate_technician_id = create_extra_technician()

    response = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": alternate_technician_id},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "EN_PROCESO"
    assert body["tecnico_asignado_id"] == alternate_technician_id


def test_client_cannot_assign_or_start_a_pending_ticket(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    client_headers = auth_headers(client, "cliente@demo.com")

    assignment = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=client_headers,
        json={"tecnico_asignado_id": technician_id},
    )
    transition = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=client_headers,
        json={"estado": "EN_PROCESO"},
    )

    assert assignment.status_code == 403
    assert transition.status_code == 409
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=client_headers).json()
    assert detail["estado"] == "PENDIENTE"
    assert detail["tecnico_asignado_id"] is None


def test_other_technician_cannot_operate_assigned_ticket(client):
    ticket = create_ticket(client)
    assigned_technician_id = get_id_by_email("tecnico@herlles.com")
    create_extra_technician()
    admin_headers = auth_headers(client, "admin@herlles.com")
    client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": assigned_technician_id},
    )

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=auth_headers(client, "tecnico.extra@herlles.com"),
        json={"estado": "EN_PROCESO"},
    )

    assert response.status_code == 403
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=admin_headers).json()
    assert detail["estado"] == "ASIGNADO"


def test_ticket_message_endpoints_no_longer_exist(client):
    ticket = create_ticket(client)
    client_headers = auth_headers(client, "cliente@demo.com")

    assert client.get(f"/api/tickets/{ticket['id']}/mensajes", headers=client_headers).status_code == 404
    assert client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=client_headers,
        json={"mensaje": "Ya no existe conversacion."},
    ).status_code == 404


def prepare_in_progress_ticket(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")

    assigned = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )
    assert assigned.status_code == 200

    in_progress = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "EN_PROCESO"},
    )
    assert in_progress.status_code == 200
    return in_progress.json()


def test_assigned_technician_resolves_ticket_with_solution(client):
    ticket = prepare_in_progress_ticket(client)
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    solution = "Se corrigio la configuracion y se valido la emision."

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "RESUELTO", "solucion": solution},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "RESUELTO"
    assert body["solucion"] == solution
    assert body["fecha_resolucion"] is not None
    assert body["fecha_actualizacion"] is not None
    events = [item["tipo_evento"] for item in body["historial"]]
    assert "TICKET_RESUELTO" in events
    assert "SOLUCION_REGISTRADA" in events


def test_resolution_requires_non_empty_solution_without_fake_history(client):
    ticket = prepare_in_progress_ticket(client)
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    admin_headers = auth_headers(client, "admin@herlles.com")

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "RESUELTO", "solucion": "   "},
    )

    assert response.status_code == 422
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=admin_headers).json()
    assert detail["estado"] == "EN_PROCESO"
    assert detail["solucion"] is None
    assert all(item["tipo_evento"] != "TICKET_RESUELTO" for item in detail["historial"])


def test_owner_client_closes_resolved_ticket(client):
    ticket = prepare_in_progress_ticket(client)
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    client_headers = auth_headers(client, "cliente@demo.com")

    resolved = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "RESUELTO", "solucion": "Se aplico el ajuste tecnico requerido."},
    )
    assert resolved.status_code == 200

    admin_close = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=admin_headers,
        json={"estado": "CERRADO"},
    )
    assert admin_close.status_code == 409

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=client_headers,
        json={"estado": "CERRADO"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "CERRADO"
    assert body["fecha_cierre"] is not None
    assert any(item["tipo_evento"] == "TICKET_CERRADO" for item in body["historial"])

def test_client_history_filters_internal_operational_events(client):
    ticket = prepare_in_progress_ticket(client)
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    client_headers = auth_headers(client, "cliente@demo.com")
    categories = client.get("/api/catalogos/categorias", headers=admin_headers).json()
    priorities = client.get("/api/catalogos/prioridades", headers=admin_headers).json()

    client.patch(
        f"/api/tickets/{ticket['id']}/clasificacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"categoria_final_id": categories[0]["id"]},
    )
    client.patch(
        f"/api/tickets/{ticket['id']}/prioridad",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"prioridad_final_id": priorities[0]["id"]},
    )
    client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "RESUELTO", "solucion": "Se valido el flujo afectado."},
    )

    admin_history = client.get(f"/api/tickets/{ticket['id']}/historial", headers=admin_headers).json()
    client_history = client.get(f"/api/tickets/{ticket['id']}/historial", headers=client_headers).json()

    admin_events = {item["tipo_evento"] for item in admin_history}
    client_events = {item["tipo_evento"] for item in client_history}
    assert {"ASIGNACION_TECNICO", "CLASIFICACION_VALIDADA", "CAMBIO_PRIORIDAD", "SOLUCION_REGISTRADA"}.issubset(admin_events)
    assert "TICKET_CREADO" in client_events
    assert "CAMBIO_ESTADO" in client_events
    assert "TICKET_RESUELTO" in client_events
    assert "ASIGNACION_TECNICO" not in client_events
    assert "CLASIFICACION_VALIDADA" not in client_events
    assert "CAMBIO_PRIORIDAD" not in client_events
    assert "SOLUCION_REGISTRADA" not in client_events

def test_client_cannot_close_resolved_ticket_without_solution(client):
    ticket = prepare_in_progress_ticket(client)
    client_headers = auth_headers(client, "cliente@demo.com")

    db = TestingSessionLocal()
    try:
        ticket_row = db.get(Ticket, ticket["id"])
        resolved_status = db.scalar(select(TicketStatus).where(TicketStatus.nombre == "RESUELTO"))
        assert ticket_row is not None
        assert resolved_status is not None
        ticket_row.estado_id = resolved_status.id
        ticket_row.solucion = None
        db.commit()
    finally:
        db.close()

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=client_headers,
        json={"estado": "CERRADO"},
    )

    assert response.status_code == 422
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=client_headers).json()
    assert detail["estado"] == "RESUELTO"
    assert detail["fecha_cierre"] is None
    assert all(item["tipo_evento"] != "TICKET_CERRADO" for item in detail["historial"])
