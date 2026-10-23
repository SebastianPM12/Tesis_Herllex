import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.infrastructure.security import get_password_hash
from app.infrastructure.database.base import Base
from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.attachments import get_file_storage
from app.presentation.api.dependencies.ml import get_managed_ticket_creator
from app.presentation.api.dependencies.tickets import get_ticket_uow
from app.application.tickets.create_ticket import CreateTicket
from app.infrastructure.attachments.local_file_storage import LocalFileStorageAdapter
from app.main import app
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.user import User
from app.seed import seed_catalogs


engine = create_engine(
    "sqlite+pysqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


def legacy_ticket_creator(uow=Depends(get_ticket_uow)):
    return CreateTicket(uow)


@pytest.fixture(autouse=True)
def database():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        roles = seed_catalogs(db)
        client = Client(
            razon_social="Andes Motors S.A.C.",
            ruc="20600000001",
            correo="soporte@andesmotors.com",
            activo=True,
        )
        db.add(client)
        db.flush()
        system = System(nombre="Sistema Automotriz", activo=True)
        db.add(system)
        db.flush()
        db.add(ClientSystem(cliente_id=client.id, sistema_id=system.id, activo=True))
        db.flush()
        db.add_all(
            [
                User(
                    cliente_id=None,
                    rol_id=roles["ADMINISTRADOR"].id,
                    nombres="Osmar",
                    apellidos="Herlles",
                    correo="admin@herlles.com",
                    password_hash=get_password_hash("123456"),
                    activo=True,
                ),
                User(
                    cliente_id=None,
                    rol_id=roles["TECNICO"].id,
                    nombres="Daniel",
                    apellidos="Quispe",
                    correo="tecnico@herlles.com",
                    password_hash=get_password_hash("123456"),
                    activo=True,
                ),
                User(
                    cliente_id=None,
                    rol_id=roles["SUPERVISOR_TECNICO"].id,
                    nombres="Sofia",
                    apellidos="Supervisora",
                    correo="supervisor@herlles.com",
                    password_hash=get_password_hash("123456"),
                    activo=True,
                ),
                User(
                    cliente_id=client.id,
                    rol_id=roles["CLIENTE"].id,
                    nombres="Mariana",
                    apellidos="Salazar",
                    correo="cliente@demo.com",
                    password_hash=get_password_hash("123456"),
                    activo=True,
                ),
            ]
        )
        db.commit()
        yield
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client(tmp_path):
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_file_storage] = lambda: LocalFileStorageAdapter(tmp_path / "attachments")
    app.dependency_overrides[get_managed_ticket_creator] = legacy_ticket_creator
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def auth_headers(client: TestClient, correo: str) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"correo": correo, "contrasena": "123456"})
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def get_id_by_email(correo: str) -> int:
    db: Session = TestingSessionLocal()
    try:
        user = db.scalar(select(User).where(User.correo == correo))
        assert user is not None
        return user.id
    finally:
        db.close()


def get_first_system() -> int:
    db: Session = TestingSessionLocal()
    try:
        system = db.scalar(select(System))
        assert system is not None
        return system.id
    finally:
        db.close()
