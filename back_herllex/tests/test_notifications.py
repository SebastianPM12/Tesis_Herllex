from conftest import auth_headers, get_first_system_and_module, get_id_by_email


def test_assignment_creates_notification_for_technician(client):
    system_id, module_id = get_first_system_and_module()
    ticket_response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "modulo_id": module_id,
            "titulo": "Error critico",
            "descripcion": "No se puede ingresar al modulo principal.",
        },
    )
    technician_id = get_id_by_email("tecnico@herlles.com")

    client.patch(
        f"/api/tickets/{ticket_response.json()['id']}/asignacion",
        headers=auth_headers(client, "admin@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )

    response = client.get("/api/notificaciones", headers=auth_headers(client, "tecnico@herlles.com"))

    assert response.status_code == 200
    notifications = response.json()
    assert any(item["tipo"] == "TICKET_ASIGNADO" for item in notifications)


def test_first_public_technician_reply_sets_first_response_date(client):
    system_id, module_id = get_first_system_and_module()
    ticket_response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "modulo_id": module_id,
            "titulo": "Falla en factura",
            "descripcion": "La factura no se registra correctamente.",
        },
    )
    ticket = ticket_response.json()
    technician_id = get_id_by_email("tecnico@herlles.com")
    client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "admin@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )

    response = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=auth_headers(client, "tecnico@herlles.com"),
        json={"mensaje": "Estamos revisando el caso.", "es_interno": False},
    )

    assert response.status_code == 201
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=auth_headers(client, "tecnico@herlles.com")).json()
    assert detail["fecha_primera_respuesta"] is not None
    assert any(item["tipo_evento"] == "PRIMERA_RESPUESTA" for item in detail["historial"])
