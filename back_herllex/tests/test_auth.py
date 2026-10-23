import pytest
from sqlalchemy import select

from conftest import TestingSessionLocal, auth_headers, get_id_by_email
from app.infrastructure.security import decode_access_token, get_password_hash, verify_password
from app.infrastructure.database.models.user import User


def login_with_password(client, correo: str, contrasena: str):
    return client.post("/api/auth/login", json={"correo": correo, "contrasena": contrasena})


def headers_from_token(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_password_hash_is_not_plain_text():
    password_hash = get_password_hash("123456")
    assert password_hash != "123456"
    assert verify_password("123456", password_hash)


def test_login_returns_jwt_and_user(client):
    response = login_with_password(client, "admin@herlles.com", "123456")

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["rol"] == "ADMINISTRADOR"
    assert body["user"]["debe_cambiar_password"] is False
    assert "password_hash" not in body["user"]
    assert decode_access_token(body["access_token"]) is not None


def test_login_rate_limit_blocks_repeated_failures(client):
    payload = {"correo": "rate-limit@demo.com", "contrasena": "incorrecta"}

    for _ in range(5):
        response = client.post("/api/auth/login", json=payload)
        assert response.status_code == 401

    response = client.post("/api/auth/login", json=payload)

    assert response.status_code == 429


@pytest.mark.parametrize(
    ("correo", "nombre"),
    [
        ("admin@herlles.com", "Admin Perfil"),
        ("tecnico@herlles.com", "Tecnico Perfil"),
        ("cliente@demo.com", "Cliente Perfil"),
    ],
)
def test_all_roles_can_update_personal_profile(client, correo, nombre):
    headers = auth_headers(client, correo)

    response = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"nombres": nombre, "apellidos": "Actualizado", "telefono": "900000001"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["nombres"] == nombre
    assert body["apellidos"] == "Actualizado"
    assert body["telefono"] == "900000001"
    assert body["debe_cambiar_password"] is False
    assert "password_hash" not in body


def test_authenticated_user_can_update_own_profile(client):
    headers = auth_headers(client, "cliente@demo.com")

    response = client.patch(
        "/api/auth/me",
        headers=headers,
        json={
            "nombres": "Mariana Actualizada",
            "apellidos": "Salazar Test",
            "correo": "mariana.perfil@demo.com",
            "telefono": "999111222",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["nombres"] == "Mariana Actualizada"
    assert body["apellidos"] == "Salazar Test"
    assert body["correo"] == "mariana.perfil@demo.com"
    assert body["telefono"] == "999111222"
    assert body["rol"] == "CLIENTE"
    assert body["cliente_id"] is not None
    assert body["cliente"] == "Andes Motors S.A.C."
    assert "password_hash" not in body

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["correo"] == "mariana.perfil@demo.com"


def test_profile_update_rejects_admin_fields(client):
    headers = auth_headers(client, "cliente@demo.com")

    response = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"rol_id": 1, "cliente_id": None, "activo": False},
    )

    assert response.status_code == 422

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    body = me.json()
    assert body["rol"] == "CLIENTE"
    assert body["cliente_id"] is not None
    assert body["activo"] is True


def test_profile_update_rejects_duplicate_email(client):
    response = client.patch(
        "/api/auth/me",
        headers=auth_headers(client, "cliente@demo.com"),
        json={"correo": "admin@herlles.com"},
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "El correo ya esta registrado."


def test_authenticated_user_can_change_own_password(client):
    headers = auth_headers(client, "tecnico@herlles.com")

    response = client.patch(
        "/api/auth/me/password",
        headers=headers,
        json={
            "contrasena_actual": "123456",
            "contrasena_nueva": "654321",
            "contrasena_nueva_confirmacion": "654321",
        },
    )

    assert response.status_code == 200
    assert response.json() == {"detail": "Contrasena actualizada correctamente."}
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    old_login = login_with_password(client, "tecnico@herlles.com", "123456")
    assert old_login.status_code == 401

    new_login = login_with_password(client, "tecnico@herlles.com", "654321")
    assert new_login.status_code == 200


def test_change_password_rejects_invalid_current_password(client):
    response = client.patch(
        "/api/auth/me/password",
        headers=auth_headers(client, "admin@herlles.com"),
        json={
            "contrasena_actual": "incorrecta",
            "contrasena_nueva": "654321",
            "contrasena_nueva_confirmacion": "654321",
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "La contrasena actual no es correcta."


def test_change_password_rejects_same_password_and_confirmation_mismatch(client):
    headers = auth_headers(client, "admin@herlles.com")

    same_password = client.patch(
        "/api/auth/me/password",
        headers=headers,
        json={
            "contrasena_actual": "123456",
            "contrasena_nueva": "123456",
            "contrasena_nueva_confirmacion": "123456",
        },
    )
    assert same_password.status_code == 400
    assert same_password.json()["detail"] == "La nueva contrasena debe ser diferente de la contrasena actual."

    mismatch = client.patch(
        "/api/auth/me/password",
        headers=headers,
        json={
            "contrasena_actual": "123456",
            "contrasena_nueva": "654321",
            "contrasena_nueva_confirmacion": "654322",
        },
    )
    assert mismatch.status_code == 422


def test_technician_cannot_update_active_from_profile(client):
    headers = auth_headers(client, "tecnico@herlles.com")

    response = client.patch("/api/auth/me", headers=headers, json={"activo": False})

    assert response.status_code == 422
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["activo"] is True


def test_admin_can_reset_technician_password_and_user_must_change_it(client):
    technician_id = get_id_by_email("tecnico@herlles.com")

    reset = client.post(
        f"/api/usuarios/{technician_id}/restablecer-password",
        headers=auth_headers(client, "admin@herlles.com"),
    )

    assert reset.status_code == 200
    reset_body = reset.json()
    temporary_password = reset_body["password_temporal"]
    assert reset_body["mensaje"] == "Contrasena restablecida correctamente."
    assert len(temporary_password) >= 6
    assert "password_hash" not in reset_body

    db = TestingSessionLocal()
    try:
        technician = db.scalar(select(User).where(User.id == technician_id))
        assert technician is not None
        assert technician.debe_cambiar_password is True
        assert technician.password_hash != temporary_password
        assert verify_password(temporary_password, technician.password_hash)
    finally:
        db.close()

    old_login = login_with_password(client, "tecnico@herlles.com", "123456")
    assert old_login.status_code == 401

    temp_login = login_with_password(client, "tecnico@herlles.com", temporary_password)
    assert temp_login.status_code == 200
    temp_body = temp_login.json()
    assert temp_body["user"]["debe_cambiar_password"] is True
    temp_headers = headers_from_token(temp_body["access_token"])

    me = client.get("/api/auth/me", headers=temp_headers)
    assert me.status_code == 200
    assert me.json()["debe_cambiar_password"] is True

    blocked = client.get("/api/tickets", headers=temp_headers)
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == "Debes cambiar tu contrasena antes de continuar."

    normal_change = client.patch(
        "/api/auth/me/password",
        headers=temp_headers,
        json={
            "contrasena_actual": temporary_password,
            "contrasena_nueva": "987654",
            "contrasena_nueva_confirmacion": "987654",
        },
    )
    assert normal_change.status_code == 403

    required_change = client.patch(
        "/api/auth/me/required-password",
        headers=temp_headers,
        json={"contrasena_nueva": "987654", "contrasena_nueva_confirmacion": "987654"},
    )
    assert required_change.status_code == 200
    assert required_change.json()["debe_cambiar_password"] is False
    assert "password_hash" not in required_change.json()

    temporary_login_again = login_with_password(client, "tecnico@herlles.com", temporary_password)
    assert temporary_login_again.status_code == 401

    definitive_login = login_with_password(client, "tecnico@herlles.com", "987654")
    assert definitive_login.status_code == 200
    assert definitive_login.json()["user"]["debe_cambiar_password"] is False


def test_admin_can_reset_client_password(client):
    client_user_id = get_id_by_email("cliente@demo.com")

    reset = client.post(
        f"/api/usuarios/{client_user_id}/restablecer-password",
        headers=auth_headers(client, "admin@herlles.com"),
    )

    assert reset.status_code == 200
    temporary_password = reset.json()["password_temporal"]
    temp_login = login_with_password(client, "cliente@demo.com", temporary_password)
    assert temp_login.status_code == 200
    assert temp_login.json()["user"]["debe_cambiar_password"] is True


def test_non_admin_roles_cannot_reset_passwords(client):
    admin_id = get_id_by_email("admin@herlles.com")

    technician_response = client.post(
        f"/api/usuarios/{admin_id}/restablecer-password",
        headers=auth_headers(client, "tecnico@herlles.com"),
    )
    client_response = client.post(
        f"/api/usuarios/{admin_id}/restablecer-password",
        headers=auth_headers(client, "cliente@demo.com"),
    )

    assert technician_response.status_code == 403
    assert client_response.status_code == 403


def test_admin_cannot_reset_own_password_from_user_admin(client):
    admin_id = get_id_by_email("admin@herlles.com")

    response = client.post(
        f"/api/usuarios/{admin_id}/restablecer-password",
        headers=auth_headers(client, "admin@herlles.com"),
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Usa Mi Perfil para cambiar tu propia contrasena."


def test_user_update_no_longer_accepts_password_field(client):
    technician_id = get_id_by_email("tecnico@herlles.com")

    response = client.put(
        f"/api/usuarios/{technician_id}",
        headers=auth_headers(client, "admin@herlles.com"),
        json={"contrasena": "654321"},
    )

    assert response.status_code == 422
    old_login = login_with_password(client, "tecnico@herlles.com", "123456")
    assert old_login.status_code == 200
