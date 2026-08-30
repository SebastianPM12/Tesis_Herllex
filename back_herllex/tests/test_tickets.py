from conftest import auth_headers, get_first_system_and_module, get_id_by_email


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
