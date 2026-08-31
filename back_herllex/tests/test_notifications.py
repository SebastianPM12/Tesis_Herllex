from sqlalchemy import select

from conftest import TestingSessionLocal, auth_headers, get_first_system_and_module, get_id_by_email
from app.core.security import get_password_hash
from app.models.client import Client
from app.models.notification import Notification
from app.models.role import Role
from app.models.user import User


def create_ticket(client, title="Ticket de integracion notificaciones"):
    system_id, module_id = get_first_system_and_module()
    response = client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={
            "sistema_id": system_id,
            "modulo_id": module_id,
            "titulo": title,
            "descripcion": "Validacion funcional de notificaciones internas.",
        },
    )
    assert response.status_code == 201
    return response.json()


def assign_ticket(client, ticket_id: int) -> int:
    technician_id = get_id_by_email("tecnico@herlles.com")
    response = client.patch(
        f"/api/tickets/{ticket_id}/asignacion",
        headers=auth_headers(client, "admin@herlles.com"),
        json={"tecnico_asignado_id": technician_id},
    )
    assert response.status_code == 200
    return technician_id


def get_notifications(client, correo: str, leida: bool | None = None) -> list[dict]:
    params = {} if leida is None else {"leida": leida}
    response = client.get("/api/notificaciones", headers=auth_headers(client, correo), params=params)
    assert response.status_code == 200
    return response.json()


def create_extra_client_user() -> int:
    db = TestingSessionLocal()
    try:
        role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
        assert role is not None
        client = Client(
            razon_social="Pacific Retail S.A.C.",
            ruc="20600000099",
            correo="soporte@pacificretail.com",
            activo=True,
        )
        db.add(client)
        db.flush()
        user = User(
            cliente_id=client.id,
            rol_id=role.id,
            nombres="Lucia",
            apellidos="Ramos",
            correo="cliente.b@demo.com",
            password_hash=get_password_hash("123456"),
            activo=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user.id
    finally:
        db.close()


def insert_notification(usuario_id: int, tipo: str = "PRUEBA", ticket_id: int | None = None) -> int:
    db = TestingSessionLocal()
    try:
        notification = Notification(
            usuario_id=usuario_id,
            ticket_id=ticket_id,
            tipo=tipo,
            titulo="Notificacion de prueba",
            mensaje="Contenido de prueba",
        )
        db.add(notification)
        db.commit()
        db.refresh(notification)
        return notification.id
    finally:
        db.close()


def test_ticket_creation_notifies_active_admins(client):
    ticket = create_ticket(client)

    notifications = get_notifications(client, "admin@herlles.com")

    assert any(
        item["tipo"] == "TICKET_CREADO"
        and item["ticket_id"] == ticket["id"]
        and item["leida"] is False
        for item in notifications
    )


def test_assignment_creates_notification_for_technician(client):
    ticket = create_ticket(client, "Error critico")
    technician_id = assign_ticket(client, ticket["id"])

    notifications = get_notifications(client, "tecnico@herlles.com")

    assert any(
        item["usuario_id"] == technician_id
        and item["tipo"] == "TICKET_ASIGNADO"
        and item["ticket_id"] == ticket["id"]
        and item["leida"] is False
        for item in notifications
    )


def test_user_can_list_and_mark_only_own_notifications(client):
    client_a_id = get_id_by_email("cliente@demo.com")
    client_b_id = create_extra_client_user()
    own_notification_id = insert_notification(client_a_id)
    other_notification_id = insert_notification(client_b_id)

    notifications = get_notifications(client, "cliente@demo.com")

    assert {item["usuario_id"] for item in notifications} == {client_a_id}
    assert own_notification_id in {item["id"] for item in notifications}
    assert other_notification_id not in {item["id"] for item in notifications}

    forbidden = client.patch(
        f"/api/notificaciones/{other_notification_id}/leer",
        headers=auth_headers(client, "cliente@demo.com"),
    )
    assert forbidden.status_code == 404

    marked = client.patch(
        f"/api/notificaciones/{own_notification_id}/leer",
        headers=auth_headers(client, "cliente@demo.com"),
    )
    assert marked.status_code == 200
    assert marked.json()["leida"] is True
    assert marked.json()["fecha_lectura"] is not None

    unread = get_notifications(client, "cliente@demo.com", leida=False)
    assert own_notification_id not in {item["id"] for item in unread}


def test_mark_all_notifications_updates_only_current_user(client):
    client_a_id = get_id_by_email("cliente@demo.com")
    client_b_id = create_extra_client_user()
    own_ids = {insert_notification(client_a_id), insert_notification(client_a_id)}
    other_id = insert_notification(client_b_id)

    response = client.patch("/api/notificaciones/leer-todas", headers=auth_headers(client, "cliente@demo.com"))

    assert response.status_code == 200
    assert response.json()["actualizadas"] == len(own_ids)

    db = TestingSessionLocal()
    try:
        own_notifications = list(db.scalars(select(Notification).where(Notification.id.in_(own_ids))).all())
        other_notification = db.get(Notification, other_id)
        assert all(notification.leida for notification in own_notifications)
        assert all(notification.fecha_lectura is not None for notification in own_notifications)
        assert other_notification is not None
        assert other_notification.leida is False
        assert other_notification.fecha_lectura is None
    finally:
        db.close()


def test_personal_endpoint_returns_only_current_staff_user_notifications(client):
    admin_id = get_id_by_email("admin@herlles.com")
    technician_id = get_id_by_email("tecnico@herlles.com")
    admin_notification_id = insert_notification(admin_id, tipo="ADMIN_ONLY")
    technician_notification_id = insert_notification(technician_id, tipo="TECH_ONLY")

    admin_notifications = get_notifications(client, "admin@herlles.com")
    technician_notifications = get_notifications(client, "tecnico@herlles.com")

    assert {item["usuario_id"] for item in admin_notifications} == {admin_id}
    assert admin_notification_id in {item["id"] for item in admin_notifications}
    assert technician_notification_id not in {item["id"] for item in admin_notifications}
    assert {item["usuario_id"] for item in technician_notifications} == {technician_id}
    assert technician_notification_id in {item["id"] for item in technician_notifications}
    assert admin_notification_id not in {item["id"] for item in technician_notifications}


def test_first_public_technician_reply_sets_first_response_date(client):
    ticket = create_ticket(client, "Falla en factura")
    assign_ticket(client, ticket["id"])

    response = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=auth_headers(client, "tecnico@herlles.com"),
        json={"mensaje": "Estamos revisando el caso.", "es_interno": False},
    )

    assert response.status_code == 201
    detail = client.get(f"/api/tickets/{ticket['id']}", headers=auth_headers(client, "tecnico@herlles.com")).json()
    assert detail["fecha_primera_respuesta"] is not None
    assert any(item["tipo_evento"] == "PRIMERA_RESPUESTA" for item in detail["historial"])


def test_public_messages_create_role_scoped_notifications(client):
    ticket = create_ticket(client)
    assign_ticket(client, ticket["id"])

    client_message = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=auth_headers(client, "cliente@demo.com"),
        json={"mensaje": "Agrego mas detalle del problema.", "es_interno": False},
    )
    assert client_message.status_code == 201
    technician_notifications = get_notifications(client, "tecnico@herlles.com")
    assert any(item["tipo"] == "RESPUESTA_CLIENTE" and item["ticket_id"] == ticket["id"] for item in technician_notifications)

    before_internal = [item for item in get_notifications(client, "cliente@demo.com") if item["tipo"] == "RESPUESTA_SOPORTE"]
    internal_note = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=auth_headers(client, "tecnico@herlles.com"),
        json={"mensaje": "Nota interna para soporte.", "es_interno": True},
    )
    assert internal_note.status_code == 201
    after_internal = [item for item in get_notifications(client, "cliente@demo.com") if item["tipo"] == "RESPUESTA_SOPORTE"]
    assert len(after_internal) == len(before_internal)

    public_reply = client.post(
        f"/api/tickets/{ticket['id']}/mensajes",
        headers=auth_headers(client, "tecnico@herlles.com"),
        json={"mensaje": "Te dejamos una respuesta publica.", "es_interno": False},
    )
    assert public_reply.status_code == 201
    client_notifications = get_notifications(client, "cliente@demo.com")
    assert any(item["tipo"] == "RESPUESTA_SOPORTE" and item["ticket_id"] == ticket["id"] for item in client_notifications)


def test_resolution_and_close_notify_client(client):
    ticket = create_ticket(client)
    assign_ticket(client, ticket["id"])
    tech_headers = auth_headers(client, "tecnico@herlles.com")
    admin_headers = auth_headers(client, "admin@herlles.com")

    in_progress = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "EN_PROCESO"},
    )
    assert in_progress.status_code == 200

    resolved = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=tech_headers,
        json={"estado": "RESUELTO", "solucion": "Se valido y corrigio el flujo reportado."},
    )
    assert resolved.status_code == 200
    client_notifications = get_notifications(client, "cliente@demo.com")
    assert any(item["tipo"] == "TICKET_RESUELTO" and item["ticket_id"] == ticket["id"] for item in client_notifications)

    closed = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=admin_headers,
        json={"estado": "CERRADO"},
    )
    assert closed.status_code == 200
    client_notifications = get_notifications(client, "cliente@demo.com")
    assert any(item["tipo"] == "TICKET_CERRADO" and item["ticket_id"] == ticket["id"] for item in client_notifications)