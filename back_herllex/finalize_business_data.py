"""Finalize confirmed test-data cleanup. Dry-run unless --apply is supplied."""

import argparse
import json

from sqlalchemy import MetaData, Table, delete, func, inspect, select, update
from sqlalchemy.orm import Session

from app.application.tickets.create_managed_ticket import _name_key
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.user import User
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.ml.joblib_predictor import _models
from app.infrastructure.tickets.automatic_ticket import SqlAlchemyAutomaticTicketAdapter


CLIENT_ACCOUNT_ID = 7
CLIENT_ACCOUNT_EMAIL = "colegiosebastiantorito@gmail.com"
OLD_CLIENT = ("Cliente Integracion Editado 20260830095344", "20830095344")
BUSINESS_CLIENTS = {
    "C&C Aranda": "20616282817",
    "MOS BROKERS": "20610886907",
    "HERLLES INDUSTRIES S.A.C.": "20616006658",
}
PRODUCTS = {"OptyFab ERP", "ECOSISTEMA HERLLES", "OASIS"}
LINKS = {
    ("C&C Aranda", "OptyFab ERP"),
    ("MOS BROKERS", "ECOSISTEMA HERLLES"),
    ("MOS BROKERS", "OASIS"),
    *(("HERLLES INDUSTRIES S.A.C.", product) for product in PRODUCTS),
}
TEST_TECHNICIANS = {
    "tecnico.prueba@herlles.com": "Tecnico Prueba",
    "tecnico.integracion.20260830093745@herlles.com": "Tecnico Integracion Editado",
}
ML_TECHNICIANS = {"Angel Garc\u00eda", "Dario Espinoza", "Miguel Guti\u00e9rrez"}


def _business_state(db: Session, *, final: bool) -> tuple[Client, Client | None]:
    clients = list(db.scalars(select(Client).order_by(Client.id)).all())
    expected = BUSINESS_CLIENTS if final else {**BUSINESS_CLIENTS, OLD_CLIENT[0]: OLD_CLIENT[1]}
    if {(client.razon_social, client.ruc) for client in clients} != set(expected.items()):
        raise RuntimeError("El conjunto de clientes no coincide con el inventario revisado.")
    if not all(client.activo for client in clients):
        raise RuntimeError("Hay un cliente inactivo; revisar antes de continuar.")
    target = next(client for client in clients if client.ruc == BUSINESS_CLIENTS["C&C Aranda"])
    old = next((client for client in clients if client.ruc == OLD_CLIENT[1]), None)

    systems = list(db.scalars(select(System)).all())
    if {system.nombre for system in systems} != PRODUCTS or len(systems) != len(PRODUCTS):
        raise RuntimeError("Los sistemas no coinciden con los tres productos aprobados.")
    if not all(system.activo for system in systems):
        raise RuntimeError("Hay un sistema inactivo; revisar antes de continuar.")
    links = list(db.scalars(select(ClientSystem)).all())
    actual = {(link.cliente.razon_social, link.sistema.nombre) for link in links}
    if len(links) != 6 or actual != LINKS or not all(link.activo for link in links):
        raise RuntimeError("Las seis asociaciones activas no coinciden con el inventario aprobado.")
    if db.scalar(select(func.count()).select_from(Ticket)) != 0:
        raise RuntimeError("Existen tickets; la limpieza final se detiene.")
    return target, old


def _check_dependencies(db: Session, old_client_id: int, technician_ids: set[int]) -> None:
    metadata = MetaData()
    schema = inspect(db.bind)
    for table_name in schema.get_table_names():
        for fk in schema.get_foreign_keys(table_name):
            referred = fk["referred_table"]
            if referred not in {"usuarios", "clientes"}:
                continue
            if fk["referred_columns"] != ["id"] or len(fk["constrained_columns"]) != 1:
                raise RuntimeError(f"FK no revisada: {table_name}")
            table = Table(table_name, metadata, autoload_with=db.bind)
            column = fk["constrained_columns"][0]
            ids = technician_ids if referred == "usuarios" else {old_client_id}
            count = db.scalar(select(func.count()).select_from(table).where(table.c[column].in_(ids)))
            expected = 1 if (table_name, column, referred) == ("usuarios", "cliente_id", "clientes") else 0
            if count != expected:
                raise RuntimeError(f"Referencia inesperada en {table_name}.{column}: {count}")


def _check_ml_candidates(db: Session, *, final: bool) -> None:
    labels = set(map(str, _models()[2]["asignacion"].classes_))
    if {_name_key(label) for label in labels} != {_name_key(name) for name in ML_TECHNICIANS}:
        raise RuntimeError("Las etiquetas del modelo ML cambiaron.")
    candidates = SqlAlchemyAutomaticTicketAdapter(db).technician_candidates()
    for label in labels:
        matches = [item for item in candidates if _name_key(item.full_name) == _name_key(label)]
        if len(matches) != 1 or not matches[0].active:
            raise RuntimeError(f"La etiqueta ML {label} no corresponde a un unico tecnico activo.")
    if final and len(candidates) != len(labels):
        raise RuntimeError("Hay tecnicos adicionales que podrian participar en la asignacion.")


def _preflight(db: Session) -> tuple[User, Client, set[int], dict[str, object]]:
    target, old = _business_state(db, final=False)
    if old is None:
        raise RuntimeError("El cliente de integracion ya no existe; revisar antes de ejecutar.")
    old = db.scalar(select(Client).where(Client.id == old.id).with_for_update())
    target = db.scalar(select(Client).where(Client.id == target.id).with_for_update())
    user = db.scalar(select(User).where(User.id == CLIENT_ACCOUNT_ID).with_for_update())
    if (user is None or user.correo != CLIENT_ACCOUNT_EMAIL or user.rol.nombre != "CLIENTE"
            or user.cliente_id != old.id or not user.activo):
        raise RuntimeError("La cuenta CLIENTE no coincide con el registro confirmado.")
    linked_users = list(db.scalars(select(User.id).where(User.cliente_id == old.id)).all())
    if linked_users != [user.id]:
        raise RuntimeError("Otro usuario depende del cliente de integracion.")
    technicians = list(db.scalars(select(User).where(User.correo.in_(TEST_TECHNICIANS)).with_for_update()).all())
    if len(technicians) != len(TEST_TECHNICIANS):
        raise RuntimeError("No se localizaron exactamente los dos tecnicos de prueba.")
    for technician in technicians:
        if (f"{technician.nombres} {technician.apellidos}" != TEST_TECHNICIANS[technician.correo]
                or technician.rol.nombre != "TECNICO" or technician.cliente_id is not None):
            raise RuntimeError("Un tecnico de prueba no coincide con el registro confirmado.")
    ids = {technician.id for technician in technicians}
    _check_dependencies(db, old.id, ids)
    _check_ml_candidates(db, final=False)
    unchanged = {column.name: getattr(user, column.name) for column in User.__table__.columns
                 if column.name != "cliente_id"}
    return user, target, ids, unchanged


def _verify_result(db: Session, account_unchanged: dict[str, object], removed_ids: set[int]) -> dict:
    target, old = _business_state(db, final=True)
    if old is not None:
        raise RuntimeError("El cliente de integracion continua en la base.")
    db.expire_all()
    user = db.get(User, CLIENT_ACCOUNT_ID)
    if user is None or user.cliente_id != target.id:
        raise RuntimeError("La cuenta CLIENTE no quedo vinculada a C&C Aranda.")
    if any(getattr(user, key) != value for key, value in account_unchanged.items()):
        raise RuntimeError("Se modifico otro dato de la cuenta CLIENTE.")
    if db.scalars(select(User.id).where(User.id.in_(removed_ids))).first() is not None:
        raise RuntimeError("Permanece un tecnico de prueba.")
    _check_ml_candidates(db, final=True)
    return {"client_user_id": user.id, "client_id": target.id,
            "deleted_test_technician_ids": sorted(removed_ids), "tickets": 0,
            "business_clients": 3, "systems": 3, "client_system_links": 6,
            "active_ml_technicians": 3}


def apply_final_cleanup(db: Session) -> dict:
    user, target, technician_ids, account_unchanged = _preflight(db)
    old_client_id = user.cliente_id
    changed = db.execute(update(User).where(User.id == user.id, User.cliente_id == old_client_id)
                         .values(cliente_id=target.id,
                                 fecha_actualizacion=account_unchanged["fecha_actualizacion"]))
    if changed.rowcount != 1:
        raise RuntimeError("La cuenta CLIENTE cambio durante la operacion.")
    if db.execute(delete(User).where(User.id.in_(technician_ids))).rowcount != 2:
        raise RuntimeError("No se eliminaron exactamente los dos tecnicos de prueba.")
    if db.execute(delete(Client).where(Client.id == old_client_id)).rowcount != 1:
        raise RuntimeError("No se elimino exactamente el cliente de integracion.")
    return _verify_result(db, account_unchanged, technician_ids)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Confirmar la transaccion de limpieza")
    args = parser.parse_args()
    with SessionLocal() as db:
        with db.begin():
            user, target, technician_ids, _ = _preflight(db)
            print(json.dumps({"plan": "Mover solo cliente_id del usuario CLIENTE y eliminar cliente/tecnicos de prueba",
                              "user_id": user.id, "target_client": target.razon_social,
                              "test_technician_ids": sorted(technician_ids), "tickets": 0}, ensure_ascii=True))
            if not args.apply:
                return
            result = apply_final_cleanup(db)
        print(json.dumps({"committed": True, **result}, ensure_ascii=True))


if __name__ == "__main__":
    main()
