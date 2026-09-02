from conftest import auth_headers


VALID_CLIENT_PAYLOAD = {
    "razon_social": "Cliente RUC Obligatorio S.A.C.",
    "ruc": "20612345678",
    "correo": "ruc.obligatorio@example.com",
    "telefono": "999888777",
    "direccion": "Av. Integracion 123",
    "activo": True,
}


def test_create_client_without_ruc_is_rejected(client):
    payload = {key: value for key, value in VALID_CLIENT_PAYLOAD.items() if key != "ruc"}

    response = client.post("/api/clientes", headers=auth_headers(client, "admin@herlles.com"), json=payload)

    assert response.status_code == 422


def test_create_client_with_null_ruc_is_rejected(client):
    payload = {**VALID_CLIENT_PAYLOAD, "ruc": None}

    response = client.post("/api/clientes", headers=auth_headers(client, "admin@herlles.com"), json=payload)

    assert response.status_code == 422


def test_create_client_with_valid_ruc_works(client):
    response = client.post("/api/clientes", headers=auth_headers(client, "admin@herlles.com"), json=VALID_CLIENT_PAYLOAD)

    assert response.status_code == 201
    body = response.json()
    assert body["razon_social"] == VALID_CLIENT_PAYLOAD["razon_social"]
    assert body["ruc"] == VALID_CLIENT_PAYLOAD["ruc"]


def test_update_client_with_null_ruc_is_rejected(client):
    headers = auth_headers(client, "admin@herlles.com")
    created = client.post("/api/clientes", headers=headers, json=VALID_CLIENT_PAYLOAD)
    assert created.status_code == 201
    client_id = created.json()["id"]

    response = client.put(f"/api/clientes/{client_id}", headers=headers, json={"ruc": None})

    assert response.status_code == 422
    detail = client.get(f"/api/clientes/{client_id}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["ruc"] == VALID_CLIENT_PAYLOAD["ruc"]


def test_existing_client_with_valid_ruc_still_works_and_system_relation_is_unchanged(client):
    headers = auth_headers(client, "admin@herlles.com")
    clients = client.get("/api/clientes", headers=headers)
    assert clients.status_code == 200
    existing = clients.json()[0]
    assert existing["ruc"] == "20600000001"

    systems = client.get(f"/api/clientes/{existing['id']}/sistemas", headers=headers)

    assert systems.status_code == 200
    assert len(systems.json()) == 1
    assert systems.json()[0]["cliente_id"] == existing["id"]
