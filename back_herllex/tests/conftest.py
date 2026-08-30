import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import get_password_hash
from app.database.base import Base
from app.dependencies.database import get_db
from app.main import app
from app.models.client import Client
from app.models.module import Module
from app.models.role import Role
from app.models.system import System
from app.models.user import User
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
        system = System(cliente_id=client.id, nombre="Sistema Automotriz", activo=True)
        db.add(system)
        db.flush()
        module = Module(sistema_id=system.id, nombre="Facturacion", activo=True)
        db.add(module)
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
def client():
    app.dependency_overrides[get_db] = override_get_db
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


def get_first_system_and_module() -> tuple[int, int]:
    db: Session = TestingSessionLocal()
    try:
        system = db.scalar(select(System))
        module = db.scalar(select(Module))
        assert system is not None
        assert module is not None
        return system.id, module.id
    finally:
        db.close()
