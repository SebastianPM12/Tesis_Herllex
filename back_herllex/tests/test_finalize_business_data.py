from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import finalize_business_data as cleanup
from app.infrastructure.database.base import Base
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.user import User


def _database(monkeypatch):
    engine = create_engine("sqlite+pysqlite:///:memory:", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    monkeypatch.setattr(cleanup, "_models", lambda: (None, None, {
        "asignacion": SimpleNamespace(classes_=sorted(cleanup.ML_TECHNICIANS))
    }))
    db = Session(engine)
    db.add_all([Role(nombre="CLIENTE"), Role(nombre="TECNICO")])
    db.flush()
    roles = {role.nombre: role.id for role in db.scalars(select(Role))}
    db.add_all([Client(razon_social=name, ruc=ruc, activo=True)
                for name, ruc in {**cleanup.BUSINESS_CLIENTS, cleanup.OLD_CLIENT[0]: cleanup.OLD_CLIENT[1]}.items()])
    db.add_all([System(nombre=name, activo=True) for name in cleanup.PRODUCTS])
    db.flush()
    clients = {item.razon_social: item for item in db.scalars(select(Client))}
    systems = {item.nombre: item for item in db.scalars(select(System))}
    db.add_all([ClientSystem(cliente_id=clients[client].id, sistema_id=systems[system].id, activo=True)
                for client, system in cleanup.LINKS])
    db.add(User(id=7, cliente_id=clients[cleanup.OLD_CLIENT[0]].id,
                rol_id=roles["CLIENTE"], nombres="Sebastian", apellidos="Pinto",
                correo=cleanup.CLIENT_ACCOUNT_EMAIL, password_hash="unchanged-hash",
                telefono="123456789", activo=True, debe_cambiar_password=True,
                fecha_actualizacion=datetime(2026, 9, 1, tzinfo=timezone.utc)))
    for user_id, (email, name) in enumerate(cleanup.TEST_TECHNICIANS.items(), start=2):
        first, last = name.split(" ", 1)
        db.add(User(id=user_id, rol_id=roles["TECNICO"], nombres=first,
                    apellidos=last, correo=email, password_hash="test-hash", activo=True))
    for user_id, name in enumerate(sorted(cleanup.ML_TECHNICIANS), start=9):
        first, last = name.split(" ", 1)
        db.add(User(id=user_id, rol_id=roles["TECNICO"], nombres=first,
                    apellidos=last, correo=f"real-{user_id}@example.com", password_hash="real-hash", activo=True))
    db.commit()
    return db, engine


def test_final_cleanup_changes_only_client_link_and_removes_confirmed_records(monkeypatch):
    db, engine = _database(monkeypatch)
    try:
        user = db.get(User, 7)
        before = {column.name: getattr(user, column.name) for column in User.__table__.columns
                  if column.name != "cliente_id"}
        db.rollback()
        with db.begin():
            result = cleanup.apply_final_cleanup(db)
        db.expire_all()
        user = db.get(User, 7)
        assert all(getattr(user, key) == value for key, value in before.items())
        assert user.cliente.razon_social == "C&C Aranda"
        assert set(db.scalars(select(Client.razon_social))) == set(cleanup.BUSINESS_CLIENTS)
        assert db.get(User, 2) is None and db.get(User, 3) is None
        assert result["active_ml_technicians"] == 3
        assert result["tickets"] == 0
    finally:
        db.close()
        engine.dispose()


def test_final_cleanup_rejects_unreviewed_technician_reference(monkeypatch):
    db, engine = _database(monkeypatch)
    try:
        db.add(Notification(usuario_id=2, tipo="TEST", titulo="Keep", mensaje="Unreviewed"))
        db.commit()
        with pytest.raises(RuntimeError, match="Referencia inesperada"):
            with db.begin():
                cleanup.apply_final_cleanup(db)
        assert db.get(User, 7).cliente.razon_social == cleanup.OLD_CLIENT[0]
        assert db.get(User, 2) is not None and db.get(User, 3) is not None
    finally:
        db.close()
        engine.dispose()
