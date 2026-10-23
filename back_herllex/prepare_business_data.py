"""Clean confirmed integration records and seed confirmed business data.

Dry-run by default. --apply commits one database transaction after all checks.
"""

import argparse
import json

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_attachment import TicketAttachment
from app.infrastructure.database.models.ticket_decision import TicketDecision
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.models.ticket_ml_prediction import TicketMlPrediction
from app.infrastructure.database.models.user import User
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.attachments.local_file_storage import LocalFileStorageAdapter
from app.infrastructure.config import settings
from app.presentation.api.schemas.client import ClientCreate


TEST_TICKETS = {
    "INC-2026-0001": ("Error en el dashboard", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0002": ("Ticket integracion frontend", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0003": ("Ticket integracion frontend fase 2A creacion", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0004": ("Ticket integracion fase 2B transiciones validas", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0005": ("Ticket integracion fase 2B pendiente a resuelto invalido", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0006": ("Ticket integracion fase 2B asignado a cerrado invalido", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0007": ("Ticket integracion fase 2B proceso a cerrado invalido", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0008": ("Ticket integracion fase 2B reasignacion sin retroceso", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0009": ("Ticket integracion fase 2B post sigue funcionando", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0010": ("Ticket integracion frontend 2C 1788120759", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0011": ("Ticket integracion frontend 2D resolver 1788122296044", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0012": ("Ticket integracion frontend 2D sin-solucion 1788122296182", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0013": ("Ticket integracion frontend 2D cerrar 1788122296308", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0014": ("Error en guardar", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0015": ("Error al genrar factura electornica", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0016": ("Sale este mensaje de waringn en color rojo cuando grabo la escuela", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0017": ("Error al generar factura", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0018": ("sadasd", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0019": ("sadas", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0020": ("dsasd", "colegiosebastiantorito@gmail.com"),
    "INC-2026-0021": ("Ticket validacion flujo operativo 2026-10-02", "cliente.integracion.20260830121116@example.com"),
    "INC-2026-0022": ("error al generar factura", "colegiosebastiantorito@gmail.com"),
}
TEST_USER_EMAILS = {
    "cliente.integracion.20260830121116@example.com": ("Cliente Integracion", "20830095344"),
    "cliente.integracion.20260830121228@example.com": ("Cliente Final 20260830121228", "60830120837"),
    "colegiosebastiantorito@gmail.com": ("Sebastian Pinto", "20830095344"),
}
TEST_CLIENTS = {
    "20830095344": "Cliente Integracion Editado 20260830095344",
    "60830120837": "Cliente Usuario Cambio 20260830120837",
}
TEST_SYSTEMS = {
    1: "Sistema Integracion Editado 20260830111728 v1",
    2: "Modulo de Tarea",
    3: "Modulo prueba 2",
    4: "Modulo prueba 2",
    5: "prueba 3 de modulo",
}
PRODUCTS = ("OptyFab ERP", "ECOSISTEMA HERLLES", "OASIS")
HERLLES_NAME = "HERLLES INDUSTRIES S.A.C."
HERLLES_RUC = "20616006658"
C_AND_C_NAME = "C&C Aranda"
C_AND_C_RUC = "20616282817"
MOS_NAME = "MOS BROKERS"
MOS_RUC = "20610886907"
SEBASTIAN_CLIENT_EMAIL = "colegiosebastiantorito@gmail.com"
ATTACHMENTS = {
    "INC-2026-0019": ("3654823.3654913 (1).pdf", "19/9a5bbd86153b4414a9717b7da1b32b61.pdf"),
    "INC-2026-0022": ("localhost_5173_ (31).png", "22/97d1a3cd98464989989dbf948fd3ebf6.png"),
}


def _count(db: Session, model: type, *conditions) -> int:
    return int(db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0)


def _check_user_references(db: Session, user: User, ticket_ids: set[int]) -> None:
    if _count(db, Ticket, Ticket.id.not_in(ticket_ids),
              (Ticket.usuario_creador_id == user.id) | (Ticket.tecnico_asignado_id == user.id) |
              (Ticket.tecnico_sugerido_id == user.id)):
        raise RuntimeError(f"User {user.correo} is referenced by a preserved ticket")
    for model in (TicketHistory, TicketDecision, Notification, TicketAttachment):
        if _count(db, model, model.usuario_id == user.id,
                  (model.ticket_id.is_(None)) | (model.ticket_id.not_in(ticket_ids))):
            raise RuntimeError(f"User {user.correo} is referenced by preserved {model.__tablename__}")


def inspect_cleanup(db: Session, delete_sebastian_client: bool = False) -> tuple[
    list[Ticket], list[User], list[Client], list[System], list[str]
]:
    tickets = list(db.scalars(select(Ticket).where(Ticket.codigo.in_(TEST_TICKETS)).with_for_update()).all())
    all_test_users = list(db.scalars(select(User).where(User.correo.in_(TEST_USER_EMAILS)).with_for_update()).all())
    by_email = {user.correo: user for user in all_test_users}
    users = [user for user in all_test_users
             if user.correo != SEBASTIAN_CLIENT_EMAIL or delete_sebastian_client]
    for ticket in tickets:
        title, owner_email = TEST_TICKETS[ticket.codigo]
        owner = by_email.get(owner_email)
        if ticket.titulo != title or owner is None or ticket.usuario_creador_id != owner.id:
            raise RuntimeError(f"Ticket {ticket.codigo} no longer matches the confirmed test record")
    ticket_ids = {ticket.id for ticket in tickets}
    if _count(db, Ticket, Ticket.id.not_in(ticket_ids)):
        raise RuntimeError("Unreviewed tickets exist; review them before cleanup")
    attachment_keys = []
    for attachment in db.scalars(select(TicketAttachment).where(TicketAttachment.ticket_id.in_(ticket_ids))):
        code = next(ticket.codigo for ticket in tickets if ticket.id == attachment.ticket_id)
        if ATTACHMENTS.get(code) != (attachment.nombre_original, attachment.clave_almacenamiento):
            raise RuntimeError(f"Unreviewed attachment on {code}; do not remove it")
        attachment_keys.append(attachment.clave_almacenamiento)
    storage = LocalFileStorageAdapter(settings.attachment_storage_path)
    for key in attachment_keys:
        if not storage._path(key).is_file():
            raise RuntimeError(f"Attachment file missing or not a regular file: {key}")

    for user in all_test_users:
        expected_name, expected_ruc = TEST_USER_EMAILS[user.correo]
        if f"{user.nombres} {user.apellidos}" != expected_name or user.rol.nombre != "CLIENTE":
            raise RuntimeError(f"Account {user.correo} no longer matches the confirmed test identity")
        if user.cliente is None or user.cliente.ruc != expected_ruc:
            raise RuntimeError(f"Account {user.correo} belongs to an unexpected client")
        if user in users:
            _check_user_references(db, user, ticket_ids)

    clients = list(db.scalars(select(Client).where(Client.ruc.in_(TEST_CLIENTS)).with_for_update()).all())
    clients_to_remove = []
    deleted_user_ids = {user.id for user in users}
    for client in clients:
        if client.razon_social != TEST_CLIENTS[client.ruc]:
            raise RuntimeError("Test client RUC now identifies a different company")
        if _count(db, Ticket, Ticket.cliente_id == client.id, Ticket.id.not_in(ticket_ids)):
            raise RuntimeError("Test client now owns an unreviewed ticket")
        remaining_users = _count(db, User, User.cliente_id == client.id,
                                 User.id.not_in(deleted_user_ids))
        if not remaining_users:
            clients_to_remove.append(client)

    systems = list(db.scalars(select(System).where(System.id.in_(TEST_SYSTEMS)).with_for_update()).all())
    for system in systems:
        if system.nombre != TEST_SYSTEMS[system.id]:
            raise RuntimeError(f"System {system.id} no longer matches the reviewed test product")
        if _count(db, Ticket, Ticket.sistema_id == system.id, Ticket.id.not_in(ticket_ids)):
            raise RuntimeError("A test-named system is now referenced by an unreviewed ticket")
        for association in db.scalars(select(ClientSystem).where(ClientSystem.sistema_id == system.id)):
            if association.cliente.ruc not in TEST_CLIENTS:
                raise RuntimeError("A test-named system is associated with an unreviewed client")
    return tickets, users, clients_to_remove, systems, attachment_keys


def cleanup_confirmed_tests(db: Session, delete_sebastian_client: bool = False) -> tuple[dict[str, int], list[str]]:
    tickets, users, clients, systems, attachment_keys = inspect_cleanup(db, delete_sebastian_client)
    ticket_ids = {ticket.id for ticket in tickets}
    results = {"tickets": 0, "ticket_decisiones": 0, "ticket_historial": 0,
               "ticket_ml_predicciones": 0, "notificaciones": 0, "ticket_adjuntos": 0,
               "usuarios": 0, "cliente_sistemas": 0, "clientes": 0, "sistemas": 0}
    if ticket_ids:
        for model in (TicketDecision, TicketMlPrediction, TicketHistory, Notification, TicketAttachment):
            results[model.__tablename__] = db.execute(delete(model).where(model.ticket_id.in_(ticket_ids))).rowcount
        results["tickets"] = db.execute(delete(Ticket).where(Ticket.id.in_(ticket_ids))).rowcount
    for user in users:
        db.delete(user)
        results["usuarios"] += 1
    db.flush()
    system_ids = {system.id for system in systems}
    if system_ids:
        results["cliente_sistemas"] += db.execute(
            delete(ClientSystem).where(ClientSystem.sistema_id.in_(system_ids))
        ).rowcount
    for client in clients:
        if _count(db, ClientSystem, ClientSystem.cliente_id == client.id):
            raise RuntimeError("Test client still has an unreviewed association")
        db.delete(client)
        results["clientes"] += 1
    for system in systems:
        db.delete(system)
        results["sistemas"] += 1
    db.flush()
    return results, attachment_keys


def _ensure_client(db: Session, name: str, ruc: str) -> Client:
    payload = ClientCreate.model_validate({"razon_social": name, "ruc": ruc, "activo": True})
    by_ruc = db.scalar(select(Client).where(Client.ruc == payload.ruc))
    by_name = list(db.scalars(select(Client).where(func.lower(Client.razon_social) == name.lower())).all())
    if len(by_name) > 1 or (by_ruc and by_name and by_ruc.id != by_name[0].id):
        raise RuntimeError(f"Ambiguous existing client: {name}")
    if by_ruc and by_ruc.razon_social != name:
        raise RuntimeError(f"RUC {ruc} is assigned to a different company")
    if by_name and by_name[0].ruc != ruc:
        raise RuntimeError(f"Company {name} has a different RUC; review before changing it")
    client = by_ruc or (by_name[0] if by_name else None)
    if client is None:
        client = Client(razon_social=name, ruc=ruc, activo=True)
        db.add(client)
        db.flush()
    client.activo = True
    return client


def _ensure_product(db: Session, name: str) -> System:
    matches = list(db.scalars(select(System).where(func.lower(System.nombre) == name.lower())).all())
    if len(matches) > 1:
        raise RuntimeError(f"Duplicate product name: {name}")
    product = matches[0] if matches else System(nombre=name, activo=True)
    if not matches:
        db.add(product)
        db.flush()
    product.nombre = name
    product.activo = True
    return product


def seed_confirmed_business_data(db: Session) -> None:
    products = {name: _ensure_product(db, name) for name in PRODUCTS}
    companies = [
        (C_AND_C_NAME, C_AND_C_RUC, ("OptyFab ERP",)),
        (MOS_NAME, MOS_RUC, ("ECOSISTEMA HERLLES", "OASIS")),
        (HERLLES_NAME, HERLLES_RUC, PRODUCTS),
    ]
    for name, ruc, product_names in companies:
        client = _ensure_client(db, name, ruc)
        for product_name in product_names:
            existing = db.scalar(select(ClientSystem).where(
                ClientSystem.cliente_id == client.id, ClientSystem.sistema_id == products[product_name].id
            ))
            if existing is None:
                db.add(ClientSystem(cliente_id=client.id, sistema_id=products[product_name].id, activo=True))
            else:
                existing.activo = True
    db.flush()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Commit the reviewed changes")
    parser.add_argument("--delete-sebastian-client", action="store_true",
                        help="Also remove the explicitly confirmed CLIENTE account; never the ADMIN account")
    args = parser.parse_args()
    with SessionLocal() as db:
        tickets, users, clients, systems, attachment_keys = inspect_cleanup(db, args.delete_sebastian_client)
        plan = {
            "confirmed_test_tickets": [ticket.codigo for ticket in tickets],
            "test_users": [user.correo for user in users],
            "test_clients": [client.razon_social for client in clients],
            "test_systems": [system.id for system in systems],
            "attachment_keys": attachment_keys,
            "confirmed_business_clients": [C_AND_C_NAME, MOS_NAME, HERLLES_NAME],
        }
        print(json.dumps(plan, ensure_ascii=True, indent=2))
        if not args.apply:
            db.rollback()
            return
        try:
            removed, attachment_keys = cleanup_confirmed_tests(db, args.delete_sebastian_client)
            seed_confirmed_business_data(db)
            db.commit()
        except Exception:
            db.rollback()
            raise
        print(json.dumps({"removed": removed, "committed": True}, ensure_ascii=True, indent=2))
        storage = LocalFileStorageAdapter(settings.attachment_storage_path)
        for key in attachment_keys:
            storage.delete(key)
        print(json.dumps({"physical_files_removed": attachment_keys}, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
