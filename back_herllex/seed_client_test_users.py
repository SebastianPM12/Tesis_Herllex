"""Convert the confirmed CLIENTE account and add one test login per company.

Dry-run by default. --apply makes one transaction and prints temporary credentials
only after it commits; the passwords are never written to a file.
"""

import argparse
import json

from sqlalchemy import MetaData, Table, func, inspect, select
from sqlalchemy.orm import Session

from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.user import User
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.security import get_password_hash
from app.infrastructure.services.user_service import generate_temporary_password
from app.presentation.api.schemas.user import UserCreate


ORIGINAL_CLIENT_USER_ID = 7
ORIGINAL_CLIENT_EMAIL = "colegiosebastiantorito@gmail.com"
COMPANIES = {
    "C&C Aranda": ("20616282817", "cliente.prueba.cc.aranda@example.com"),
    "MOS BROKERS": ("20610886907", "cliente.prueba.mos.brokers@example.com"),
    "HERLLES INDUSTRIES S.A.C.": ("20616006658", "cliente.prueba.herlles@example.com"),
}
PRODUCTS = {"OptyFab ERP", "ECOSISTEMA HERLLES", "OASIS"}
LINKS = {
    ("C&C Aranda", "OptyFab ERP"),
    ("MOS BROKERS", "ECOSISTEMA HERLLES"),
    ("MOS BROKERS", "OASIS"),
    *(("HERLLES INDUSTRIES S.A.C.", product) for product in PRODUCTS),
}


def _check_user_references(db: Session, user_id: int) -> None:
    metadata = MetaData()
    schema = inspect(db.bind)
    for table_name in schema.get_table_names():
        for fk in schema.get_foreign_keys(table_name):
            if fk["referred_table"] != "usuarios":
                continue
            if fk["referred_columns"] != ["id"] or len(fk["constrained_columns"]) != 1:
                raise RuntimeError(f"FK de usuario no revisada: {table_name}")
            table = Table(table_name, metadata, autoload_with=db.bind)
            column = fk["constrained_columns"][0]
            count = db.scalar(select(func.count()).select_from(table).where(table.c[column] == user_id))
            if count:
                raise RuntimeError(f"La cuenta original tiene {count} referencia(s) en {table_name}.{column}.")


def _business_state(db: Session) -> dict[str, Client]:
    clients = list(db.scalars(select(Client).order_by(Client.id).with_for_update()).all())
    if len(clients) != 3 or {
        (client.razon_social, client.ruc) for client in clients
    } != {(name, ruc) for name, (ruc, _) in COMPANIES.items()}:
        raise RuntimeError("Las tres empresas no coinciden con los registros aprobados.")
    if not all(client.activo for client in clients):
        raise RuntimeError("Todas las empresas deben estar activas.")
    systems = list(db.scalars(select(System)).all())
    if len(systems) != 3 or {system.nombre for system in systems} != PRODUCTS or not all(system.activo for system in systems):
        raise RuntimeError("Los tres productos aprobados cambiaron.")
    links = list(db.scalars(select(ClientSystem)).all())
    if (len(links) != 6 or {(link.cliente.razon_social, link.sistema.nombre) for link in links} != LINKS
            or not all(link.activo for link in links)):
        raise RuntimeError("Las seis asociaciones activas cambiaron.")
    if db.scalar(select(func.count()).select_from(Ticket)) != 0:
        raise RuntimeError("Existen tickets; revisar antes de convertir la cuenta.")
    return {client.razon_social: client for client in clients}


def preflight(db: Session) -> tuple[User, Role, dict[str, Client]]:
    clients = _business_state(db)
    role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
    user = db.scalar(select(User).where(User.id == ORIGINAL_CLIENT_USER_ID).with_for_update())
    if (role is None or user is None or user.correo != ORIGINAL_CLIENT_EMAIL
            or user.rol_id != role.id or user.cliente_id != clients["C&C Aranda"].id):
        raise RuntimeError("La cuenta CLIENTE ID 7 no coincide con el registro revisado.")
    if (user.nombres, user.apellidos) != ("Sebastian", "Pinto"):
        raise RuntimeError("La identidad de la cuenta CLIENTE cambio; revisar antes de convertirla.")
    target_emails = [email for _, email in COMPANIES.values()]
    if len(set(target_emails)) != 3 or db.scalar(select(User.id).where(User.correo.in_(target_emails))) is not None:
        raise RuntimeError("Ya existe uno de los correos de prueba; no duplicar cuentas.")
    _check_user_references(db, user.id)
    return user, role, clients


def apply_test_users(db: Session) -> dict[str, str]:
    user, role, clients = preflight(db)
    passwords = {name: generate_temporary_password() for name in COMPANIES}
    if len(set(passwords.values())) != 3:
        raise RuntimeError("Se generaron contrasenas temporales repetidas.")
    for name, (_, email) in COMPANIES.items():
        UserCreate.model_validate({
            "cliente_id": clients[name].id, "rol_id": role.id,
            "nombres": "Usuario", "apellidos": "Prueba",
            "correo": email, "contrasena": passwords[name], "activo": True,
        })
        if name == "C&C Aranda":
            account = user
            account.cliente_id = clients[name].id
            account.nombres = "Usuario"
            account.apellidos = "Prueba"
            account.correo = email
            account.telefono = None
        else:
            account = User(
                cliente_id=clients[name].id, rol_id=role.id,
                nombres="Usuario", apellidos="Prueba", correo=email,
                activo=True,
            )
            db.add(account)
        account.password_hash = get_password_hash(passwords[name])
        account.debe_cambiar_password = True
    db.flush()
    accounts = list(db.scalars(select(User).where(User.correo.in_(
        [email for _, email in COMPANIES.values()]
    ))).all())
    by_email = {account.correo: account for account in accounts}
    if (len(accounts) != 3 or len(by_email) != 3
            or by_email[COMPANIES["C&C Aranda"][1]].id != ORIGINAL_CLIENT_USER_ID
            or any(
                email not in by_email or by_email[email].rol_id != role.id
                or by_email[email].cliente_id != clients[name].id
                or not by_email[email].activo or not by_email[email].debe_cambiar_password
                or by_email[email].telefono is not None
                for name, (_, email) in COMPANIES.items()
            )):
        raise RuntimeError("Las tres cuentas de prueba no quedaron correctamente configuradas.")
    if db.scalar(select(User.id).where(User.correo == ORIGINAL_CLIENT_EMAIL)) is not None:
        raise RuntimeError("El correo personal sigue asociado a una cuenta CLIENTE.")
    _business_state(db)
    return {COMPANIES[name][1]: password for name, password in passwords.items()}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Confirmar la transaccion")
    args = parser.parse_args()
    with SessionLocal() as db:
        with db.begin():
            user, _, _ = preflight(db)
            print(json.dumps({"plan": "Convertir ID 7 y crear dos cuentas CLIENTE de prueba",
                              "original_user_id": user.id,
                              "accounts": list(COMPANIES)}, ensure_ascii=True))
            if not args.apply:
                return
            credentials = apply_test_users(db)
        print(json.dumps({"committed": True, "temporary_credentials": credentials}, ensure_ascii=True))


if __name__ == "__main__":
    main()
