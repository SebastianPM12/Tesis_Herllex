from pathlib import Path

from sqlalchemy import select

from app.infrastructure.security import get_password_hash
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.ticket_attachment import TicketAttachment
from app.infrastructure.database.models.user import User
from conftest import TestingSessionLocal, auth_headers, get_first_system, get_id_by_email


PNG_CONTENT = b"\x89PNG\r\n\x1a\n" + b"valid-image-content"


def create_ticket(client) -> dict:
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={"sistema_id": get_first_system(), "titulo": "Ticket con evidencia", "descripcion": "Validacion de adjuntos."},
    )
    assert response.status_code == 201
    return response.json()


def upload_png(client, ticket_id: int, correo: str = "cliente@demo.com", filename: str = "captura.png"):
    return client.post(
        f"/api/tickets/{ticket_id}/adjuntos",
        headers=auth_headers(client, correo),
        files=[("files", (filename, PNG_CONTENT, "image/png"))],
    )


def create_other_client_user() -> str:
    db = TestingSessionLocal()
    try:
        client_row = Client(razon_social="Otra empresa", ruc="20600000999", activo=True)
        db.add(client_row)
        db.flush()
        role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
        assert role is not None
        correo = "otro.cliente@demo.com"
        db.add(
            User(
                cliente_id=client_row.id,
                rol_id=role.id,
                nombres="Otro",
                apellidos="Cliente",
                correo=correo,
                password_hash=get_password_hash("123456"),
                activo=True,
            )
        )
        db.commit()
        return correo
    finally:
        db.close()


def test_owner_uploads_lists_and_downloads_private_attachment(client, tmp_path):
    ticket = create_ticket(client)
    response = upload_png(client, ticket["id"])

    assert response.status_code == 201
    attachment = response.json()[0]
    assert attachment["nombre_original"] == "captura.png"
    assert "clave_almacenamiento" not in attachment
    assert attachment["tamano_bytes"] == len(PNG_CONTENT)

    listed = client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=auth_headers(client, "cliente@demo.com"))
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()] == [attachment["id"]]

    downloaded = client.get(
        f"/api/tickets/{ticket['id']}/adjuntos/{attachment['id']}/download",
        headers=auth_headers(client, "cliente@demo.com"),
    )
    assert downloaded.status_code == 200
    assert downloaded.content == PNG_CONTENT
    assert "attachment" in downloaded.headers["content-disposition"]

    db = TestingSessionLocal()
    try:
        row = db.scalar(select(TicketAttachment))
        assert row is not None
        assert row.nombre_interno != row.nombre_original
        assert "captura.png" not in row.clave_almacenamiento
        assert Path(row.clave_almacenamiento).parts[0] == str(ticket["id"])
    finally:
        db.close()


def test_owner_uploads_multiple_attachments_in_one_operation(client):
    ticket = create_ticket(client)
    response = client.post(
        f"/api/tickets/{ticket['id']}/adjuntos",
        headers=auth_headers(client, "cliente@demo.com"),
        files=[
            ("files", ("captura-a.png", PNG_CONTENT, "image/png")),
            ("files", ("detalle.txt", b"Detalle tecnico de la incidencia", "text/plain")),
        ],
    )
    assert response.status_code == 201
    assert {item["nombre_original"] for item in response.json()} == {"captura-a.png", "detalle.txt"}
    listed = client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=auth_headers(client, "cliente@demo.com"))
    assert len(listed.json()) == 2


def test_attachment_access_uses_ticket_ownership_and_assignment(client):
    ticket = create_ticket(client)
    attachment = upload_png(client, ticket["id"]).json()[0]
    other_client = create_other_client_user()

    assert client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=auth_headers(client, other_client)).status_code == 403
    assert upload_png(client, ticket["id"], other_client).status_code == 403
    assert upload_png(client, ticket["id"], "tecnico@herlles.com").status_code == 403

    technician_id = get_id_by_email("tecnico@herlles.com")
    assigned = client.patch(
        f"/api/tickets/{ticket['id']}/asignacion",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )
    assert assigned.status_code == 200
    assert upload_png(client, ticket["id"], "tecnico@herlles.com", "tecnico.png").status_code == 403
    assert client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=auth_headers(client, "tecnico@herlles.com")).status_code == 200
    assert client.get(
        f"/api/tickets/{ticket['id']}/adjuntos/{attachment['id']}/download",
        headers=auth_headers(client, "tecnico@herlles.com"),
    ).status_code == 200
    for correo in ("supervisor@herlles.com", "admin@herlles.com"):
        assert upload_png(client, ticket["id"], correo).status_code == 403
    assert client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=auth_headers(client, "supervisor@herlles.com")).status_code == 200
    assert client.get(
        f"/api/tickets/{ticket['id']}/adjuntos/{attachment['id']}/download",
        headers=auth_headers(client, "admin@herlles.com"),
    ).status_code == 200
    assert len(client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=auth_headers(client, "cliente@demo.com")).json()) == 1


def test_attachment_rejects_format_mime_size_and_path_traversal(client):
    ticket = create_ticket(client)
    headers = auth_headers(client, "cliente@demo.com")
    cases = [
        ("malware.exe", b"MZ", "application/octet-stream"),
        ("captura.png", PNG_CONTENT, "application/pdf"),
        ("../captura.png", PNG_CONTENT, "image/png"),
        ("grande.png", b"\x89PNG\r\n\x1a\n" + b"x" * (10 * 1024 * 1024), "image/png"),
    ]
    for filename, content, mime in cases:
        response = client.post(
            f"/api/tickets/{ticket['id']}/adjuntos",
            headers=headers,
            files=[("files", (filename, content, mime))],
        )
        assert response.status_code == 422

    db = TestingSessionLocal()
    try:
        assert list(db.scalars(select(TicketAttachment)).all()) == []
    finally:
        db.close()


def test_ticket_without_attachments_returns_empty_list_and_missing_download_404(client):
    ticket = create_ticket(client)
    headers = auth_headers(client, "cliente@demo.com")
    assert client.get(f"/api/tickets/{ticket['id']}/adjuntos", headers=headers).json() == []
    assert client.get(f"/api/tickets/{ticket['id']}/adjuntos/999/download", headers=headers).status_code == 404
