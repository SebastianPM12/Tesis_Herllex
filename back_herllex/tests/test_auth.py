from app.core.security import decode_access_token, get_password_hash, verify_password


def test_password_hash_is_not_plain_text():
    password_hash = get_password_hash("123456")
    assert password_hash != "123456"
    assert verify_password("123456", password_hash)


def test_login_returns_jwt_and_user(client):
    response = client.post("/api/auth/login", json={"correo": "admin@herlles.com", "contrasena": "123456"})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["rol"] == "ADMINISTRADOR"
    assert decode_access_token(body["access_token"]) is not None


def test_login_rate_limit_blocks_repeated_failures(client):
    payload = {"correo": "rate-limit@demo.com", "contrasena": "incorrecta"}

    for _ in range(5):
        response = client.post("/api/auth/login", json=payload)
        assert response.status_code == 401

    response = client.post("/api/auth/login", json=payload)

    assert response.status_code == 429
