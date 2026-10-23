import pytest
from sqlalchemy.exc import IntegrityError

from app.infrastructure.database.models.client_system import ClientSystem
from conftest import TestingSessionLocal, auth_headers, get_first_system


SECOND_CLIENT = {
    "razon_social": "Metalurgica del Pacifico S.A.C.",
    "ruc": "20698765432",
    "correo": "soporte@metalurgica.example",
    "telefono": "999111222",
    "direccion": "Av. Industrial 456",
    "activo": True,
}


def create_client(client, headers) -> dict:
    response = client.post("/api/clientes", headers=headers, json=SECOND_CLIENT)
    assert response.status_code == 201
    return response.json()


def create_system(client, headers, name: str = "OptyFab ERP") -> dict:
    response = client.post(
        "/api/sistemas",
        headers=headers,
        json={"nombre": name, "descripcion": "Producto compartido", "activo": True},
    )
    assert response.status_code == 201
    return response.json()


def associate(client, headers, client_id: int, system_id: int) -> dict:
    response = client.post(
        "/api/cliente-sistemas",
        headers=headers,
        json={"cliente_id": client_id, "sistema_id": system_id, "activo": True},
    )
    assert response.status_code == 201
    return response.json()


def test_client_can_have_multiple_systems(client):
    admin_headers = auth_headers(client, "admin@herlles.com")
    existing_client = client.get("/api/clientes", headers=admin_headers).json()[0]
    new_system = create_system(client, admin_headers)
    associate(client, admin_headers, existing_client["id"], new_system["id"])

    systems = client.get(
        f"/api/clientes/{existing_client['id']}/sistemas",
        headers=admin_headers,
    )

    assert systems.status_code == 200
    assert {item["nombre"] for item in systems.json()} == {"Sistema Automotriz", "OptyFab ERP"}


def test_same_system_can_be_associated_with_multiple_clients(client):
    admin_headers = auth_headers(client, "admin@herlles.com")
    existing_system_id = get_first_system()
    existing_client = client.get("/api/clientes", headers=admin_headers).json()[0]
    second_client = create_client(client, admin_headers)
    associate(client, admin_headers, second_client["id"], existing_system_id)

    associations = client.get(
        "/api/cliente-sistemas",
        headers=admin_headers,
        params={"sistema_id": existing_system_id},
    )

    assert associations.status_code == 200
    assert {item["cliente_id"] for item in associations.json()} == {
        existing_client["id"],
        second_client["id"],
    }


def test_duplicate_client_system_association_is_rejected_by_api_and_database(client):
    admin_headers = auth_headers(client, "admin@herlles.com")
    existing_client = client.get("/api/clientes", headers=admin_headers).json()[0]
    system_id = get_first_system()

    duplicate = client.post(
        "/api/cliente-sistemas",
        headers=admin_headers,
        json={"cliente_id": existing_client["id"], "sistema_id": system_id},
    )
    assert duplicate.status_code == 409

    db = TestingSessionLocal()
    try:
        db.add(ClientSystem(cliente_id=existing_client["id"], sistema_id=system_id, activo=True))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()


def test_client_only_lists_active_associated_systems_and_cannot_use_another(client):
    admin_headers = auth_headers(client, "admin@herlles.com")
    client_headers = auth_headers(client, "cliente@demo.com")
    allowed_system_id = get_first_system()
    unassociated = create_system(client, admin_headers, "Sistema privado")

    listed = client.get("/api/sistemas", headers=client_headers)
    assert listed.status_code == 200
    assert {item["id"] for item in listed.json()} == {allowed_system_id}

    allowed_ticket = client.post(
        "/api/tickets",
        headers=client_headers,
        json={
            "sistema_id": allowed_system_id,
            "titulo": "Ticket para sistema permitido",
            "descripcion": "Validacion de la asociacion activa del cliente.",
        },
    )
    assert allowed_ticket.status_code == 201

    forbidden_ticket = client.post(
        "/api/tickets",
        headers=client_headers,
        json={
            "sistema_id": unassociated["id"],
            "titulo": "Ticket para sistema ajeno",
            "descripcion": "Este ticket debe ser rechazado por ownership.",
        },
    )
    assert forbidden_ticket.status_code == 404


def test_admin_can_deactivate_and_reactivate_association(client):
    admin_headers = auth_headers(client, "admin@herlles.com")
    association = client.get("/api/cliente-sistemas", headers=admin_headers).json()[0]

    disabled = client.patch(
        f"/api/cliente-sistemas/{association['id']}",
        headers=admin_headers,
        json={"activo": False},
    )
    assert disabled.status_code == 200
    assert disabled.json()["activo"] is False

    enabled = client.patch(
        f"/api/cliente-sistemas/{association['id']}",
        headers=admin_headers,
        json={"activo": True},
    )
    assert enabled.status_code == 200
    assert enabled.json()["activo"] is True


@pytest.mark.parametrize("correo", ["supervisor@herlles.com", "tecnico@herlles.com"])
def test_non_admin_staff_cannot_manage_client_system_associations(client, correo):
    headers = auth_headers(client, correo)
    system_id = get_first_system()

    assert client.get("/api/cliente-sistemas", headers=headers).status_code == 403
    assert client.post(
        "/api/cliente-sistemas",
        headers=headers,
        json={"cliente_id": 1, "sistema_id": system_id},
    ).status_code == 403


def test_ticket_creation_rejects_obsolete_module_field(client):
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": get_first_system(),
            "modulo_id": 1,
            "titulo": "Contrato sin modulo",
            "descripcion": "El campo obsoleto no debe formar parte del contrato.",
        },
    )
    assert response.status_code == 422


def test_module_endpoints_no_longer_exist(client):
    headers = auth_headers(client, "admin@herlles.com")
    system_id = get_first_system()

    assert client.get(f"/api/sistemas/{system_id}/modulos", headers=headers).status_code == 404
    assert client.get("/api/modulos/1", headers=headers).status_code == 404
