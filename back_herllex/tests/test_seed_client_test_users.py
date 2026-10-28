import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.infrastructure.database.base import Base
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.user import User
from app.infrastructure.security import verify_password
from seed_client_test_users import (
    COMPANIES, LINKS, ORIGINAL_CLIENT_EMAIL, PRODUCTS, apply_test_users,
)


def _database():
    engine = create_engine("sqlite+pysqlite:///:memory:", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    db = Session(engine)
    db.add_all([Role(nombre="CLIENTE"), Role(nombre="ADMINISTRADOR")])
    db.add_all([Client(razon_social=name, ruc=ruc, activo=True)
                for name, (ruc, _) in COMPANIES.items()])
    db.add_all([System(nombre=name, activo=True) for name in PRODUCTS])
    db.flush()
    roles = {role.nombre: role.id for role in db.scalars(select(Role))}
    clients = {client.razon_social: client.id for client in db.scalars(select(Client))}
    systems = {system.nombre: system.id for system in db.scalars(select(System))}
    db.add_all([ClientSystem(cliente_id=clients[name], sistema_id=systems[product], activo=True)
                for name, product in LINKS])
    db.add_all([
        User(id=4, rol_id=roles["ADMINISTRADOR"], nombres="Sebastian", apellidos="Pinto",
             correo="admin@example.com", password_hash="keep-admin", activo=True),
        User(id=7, cliente_id=clients["C&C Aranda"], rol_id=roles["CLIENTE"],
             nombres="Sebastian", apellidos="Pinto", correo=ORIGINAL_CLIENT_EMAIL,
             password_hash="old-client-hash", telefono="987654321", activo=True),
    ])
    db.commit()
    return db, engine


def test_creates_one_client_test_account_per_company_and_keeps_id_7():
    db, engine = _database()
    try:
        with db.begin():
            credentials = apply_test_users(db)
        assert set(credentials) == {email for _, email in COMPANIES.values()}
        users = {user.correo: user for user in db.scalars(select(User))}
        assert ORIGINAL_CLIENT_EMAIL not in users
        assert users[COMPANIES["C&C Aranda"][1]].id == 7
        for name, (_, email) in COMPANIES.items():
            user = users[email]
            assert user.cliente.razon_social == name
            assert user.rol.nombre == "CLIENTE"
            assert user.activo and user.debe_cambiar_password
            assert (user.nombres, user.apellidos, user.telefono) == ("Usuario", "Prueba", None)
            assert verify_password(credentials[email], user.password_hash)
        assert users["admin@example.com"].password_hash == "keep-admin"
    finally:
        db.close()
        engine.dispose()


def test_refuses_to_convert_a_user_with_existing_history():
    db, engine = _database()
    try:
        db.add(Notification(usuario_id=7, tipo="TEST", titulo="Keep", mensaje="Historical"))
        db.commit()
        with pytest.raises(RuntimeError, match="referencia"):
            with db.begin():
                apply_test_users(db)
        assert db.get(User, 7).correo == ORIGINAL_CLIENT_EMAIL
        assert db.scalar(select(User.id).where(User.correo == COMPANIES["MOS BROKERS"][1])) is None
    finally:
        db.close()
        engine.dispose()
