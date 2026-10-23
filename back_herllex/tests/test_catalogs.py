from conftest import auth_headers, get_first_system


EXPECTED_CATEGORIES = {
    "ERROR",
    "CONSULTA",
    "REQUERIMIENTO",
    "CONFIGURACION",
    "MEJORA",
    "SEGURIDAD",
    "RENDIMIENTO",
    "DOCUMENTACION",
}
EXPECTED_PRIORITIES = {"BAJA", "MEDIA", "ALTA", "CRITICA"}
EXPECTED_ROLES = {"CLIENTE", "TECNICO", "SUPERVISOR_TECNICO", "ADMINISTRADOR"}


def _create_ticket(client, suffix: str) -> dict:
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": get_first_system(),
            "titulo": f"Validacion de catalogo {suffix}",
            "descripcion": "Ticket temporal de prueba para validar catalogos.",
        },
    )
    assert response.status_code == 201
    return response.json()


def test_catalogs_expose_only_supported_values(client):
    admin_headers = auth_headers(client, "admin@herlles.com")

    categories = client.get("/api/catalogos/categorias", headers=admin_headers)
    priorities = client.get("/api/catalogos/prioridades", headers=admin_headers)
    roles = client.get("/api/catalogos/roles", headers=admin_headers)

    assert categories.status_code == 200
    assert {item["nombre"] for item in categories.json()} == EXPECTED_CATEGORIES
    assert priorities.status_code == 200
    assert {item["nombre"] for item in priorities.json()} == EXPECTED_PRIORITIES
    assert roles.status_code == 200
    assert {item["nombre"] for item in roles.json()} == EXPECTED_ROLES


def test_all_categories_and_priorities_are_accepted_and_unknown_ids_are_rejected(client):
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")
    categories = {
        item["nombre"]: item["id"]
        for item in client.get("/api/catalogos/categorias", headers=supervisor_headers).json()
    }
    priorities = {
        item["nombre"]: item["id"]
        for item in client.get("/api/catalogos/prioridades", headers=supervisor_headers).json()
    }
    ticket = _create_ticket(client, "completo")

    for name in EXPECTED_CATEGORIES:
        response = client.patch(
            f"/api/tickets/{ticket['id']}/clasificacion",
            headers=supervisor_headers,
            json={"categoria_final_id": categories[name]},
        )
        assert response.status_code == 200
        assert response.json()["categoria_final"] == name

    for name in EXPECTED_PRIORITIES:
        response = client.patch(
            f"/api/tickets/{ticket['id']}/prioridad",
            headers=supervisor_headers,
            json={"prioridad_final_id": priorities[name]},
        )
        assert response.status_code == 200
        assert response.json()["prioridad_final"] == name

    assert client.patch(
        f"/api/tickets/{ticket['id']}/clasificacion",
        headers=supervisor_headers,
        json={"categoria_final_id": 999999},
    ).status_code == 404
    assert client.patch(
        f"/api/tickets/{ticket['id']}/prioridad",
        headers=supervisor_headers,
        json={"prioridad_final_id": 999999},
    ).status_code == 404


def test_new_categories_propagate_to_dashboard_and_report_filters(client):
    supervisor_headers = auth_headers(client, "supervisor@herlles.com")
    display_names = {
        "SEGURIDAD": "Seguridad",
        "RENDIMIENTO": "Rendimiento",
        "DOCUMENTACION": "Documentación",
    }
    categories = {
        item["nombre"]: item["id"]
        for item in client.get("/api/catalogos/categorias", headers=supervisor_headers).json()
    }

    for name in ("SEGURIDAD", "RENDIMIENTO", "DOCUMENTACION"):
        ticket = _create_ticket(client, name.lower())
        classified = client.patch(
            f"/api/tickets/{ticket['id']}/clasificacion",
            headers=supervisor_headers,
            json={"categoria_final_id": categories[name]},
        )
        assert classified.status_code == 200

        report = client.get(
            "/api/reportes",
            headers=supervisor_headers,
            params={"categoria_id": categories[name]},
        )
        assert report.status_code == 200
        assert report.json()["total"] == 1
        assert {item["categoria_final"] for item in report.json()["items"]} == {name}

        ticket_list = client.get(
            "/api/tickets",
            headers=supervisor_headers,
            params={"categoria": display_names[name]},
        )
        assert ticket_list.status_code == 200
        assert ticket_list.json()["total"] == 1
        assert {item["categoria_final"] for item in ticket_list.json()["items"]} == {name}

    dashboard = client.get("/api/dashboard/supervisor", headers=supervisor_headers)
    assert dashboard.status_code == 200
    by_category = {item["nombre"]: item["total"] for item in dashboard.json()["ticketsPorCategoria"]}
    assert by_category["SEGURIDAD"] == 1
    assert by_category["RENDIMIENTO"] == 1
    assert by_category["DOCUMENTACION"] == 1
