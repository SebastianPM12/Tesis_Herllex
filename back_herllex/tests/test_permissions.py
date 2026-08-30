from conftest import auth_headers, get_first_system_and_module


def test_client_cannot_access_admin_clients_endpoint(client):
    response = client.get("/api/clientes", headers=auth_headers(client, "cliente@demo.com"))

    assert response.status_code == 403


def test_technician_cannot_change_unassigned_ticket(client):
    system_id, module_id = get_first_system_and_module()
    ticket_response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "modulo_id": module_id,
            "titulo": "Consulta sobre reporte",
            "descripcion": "Necesito apoyo con un reporte del sistema.",
        },
    )
    ticket = ticket_response.json()

    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=auth_headers(client, "tecnico@herlles.com"),
        json={"estado": "EN_PROCESO"},
    )

    assert response.status_code == 403
