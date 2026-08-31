from sqlalchemy import select
from conftest import TestingSessionLocal, auth_headers, get_first_system_and_module, get_id_by_email
from app.models.ticket import Ticket
from app.models.ticket_status import TicketStatus


def create_ticket(client):
    system_id, module_id = get_first_system_and_module()
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "modulo_id": module_id,
            "titulo": "Error al emitir comprobante",
            "descripcion": "El sistema muestra un error al registrar la factura.",
        },
    )
    assert response.status_code == 201
    return response.json()


def test_client_creates_ticket_with_server_owned_fields(client):
    ticket = create_ticket(client)

    assert ticket["codigo"].startswith("INC-")
    assert ticket["estado"] == "PENDIENTE"
    assert ticket["historial"][0]["tipo_evento"] == "TICKET_CREADO"
    assert ticket["categoria_predicha"] is None
    assert ticket["categoria_final"] is None


def test_admin_assigns_ticket_to_technician(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")

    response = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "admin@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "ASIGNADO"
    assert body["tecnico_asignado_id"] == technician_id
    assert any(item["tipo_evento"] == "ASIGNACION_TECNICO" for item in body["historial"])


def test_client_cannot_read_internal_messages(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    client_headers = auth_headers(client, "cliente@demo.com")

    client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=admin_headers,
        json={"tecnico_asignado_id": technician_id},
    )
    client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=tech_headers,
        json={"mensaje": "Nota interna del equipo.", "es_interno": True},
    )
    client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=tech_headers,
        json={"mensaje": "Estamos revisando el caso.", "es_interno": False},
    )

    response = client.get(f"/api/tickets/{ticket['id']}/mensajes", headers=client_headers)

    assert response.status_code == 200
    messages = response.json()
    assert len(messages) == 1
    assert messages[0]["es_interno"] is False
    assert messages[0]["mensaje"] == "Estamos revisando el caso."


def prepare_in_progress_ticket(client):
    ticket = create_ticket(client)
    technician_id = get_id_by_email("tecnico@herlles.com")
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")

    assigned = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=admin_headers,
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


def test_admin_closes_resolved_ticket_and_closed_ticket_rejects_messages(client):
    ticket = prepare_in_progress_ticket(client)
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")

    resolved = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "RESUELTO", "solucion": "Se aplico el ajuste tecnico requerido."},
    )
    assert resolved.status_code == 200

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=admin_headers,
        json={"estado": "CERRADO"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "CERRADO"
    assert body["fecha_cierre"] is not None
    assert any(item["tipo_evento"] == "TICKET_CERRADO" for item in body["historial"])

    messages = client.get(f"/api/tickets/{ticket['id']}/mensajes", headers=tech_headers)
    assert messages.status_code == 200

    public_reply = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=tech_headers,
        json={"mensaje": "Nuevo mensaje luego de cierre."},
    )
    assert public_reply.status_code == 409

    internal_note = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=admin_headers,
        json={"mensaje": "Nota interna luego de cierre.", "es_interno": True},
    )
    assert internal_note.status_code == 409


def test_client_history_filters_internal_operational_events(client):
    ticket = prepare_in_progress_ticket(client)
    admin_headers = auth_headers(client, "admin@herlles.com")
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    client_headers = auth_headers(client, "cliente@demo.com")
    categories = client.get("/api/catalogos/categorias", headers=admin_headers).json()
    priorities = client.get("/api/catalogos/prioridades", headers=admin_headers).json()

    client.patch(
        f"/api/tickets/{ticket['id']}/clasificacion",
        headers=admin_headers,
        json={"categoria_final_id": categories[0]["id"]},
    )
    client.patch(
        f"/api/tickets/{ticket['id']}/prioridad",
        headers=admin_headers,
        json={"prioridad_final_id": priorities[0]["id"]},
    )
    client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=tech_headers,
        json={"mensaje": "Nota interna operativa.", "es_interno": True},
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

def test_admin_cannot_close_resolved_ticket_without_solution(client):
    ticket = prepare_in_progress_ticket(client)
    admin_headers = auth_headers(client, "admin@herlles.com")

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
        headers=admin_headers,
        json={"estado": "CERRADO"},
    )

    assert response.status_code == 422
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=admin_headers).json()
    assert detail["estado"] == "RESUELTO"
    assert detail["fecha_cierre"] is None
    assert all(item["tipo_evento"] != "TICKET_CERRADO" for item in detail["historial"])