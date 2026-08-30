import logging

from sqlalchemy.orm import Session

from app.core.exceptions import AuthenticationError
from app.core.security import create_access_token, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository


ROLE_CLIENTE = "CLIENTE"
ROLE_TECNICO = "TECNICO"
ROLE_ADMIN = "ADMINISTRADOR"
logger = logging.getLogger("herlles.auth")


def user_full_name(user: User) -> str:
    return f"{user.nombres} {user.apellidos}".strip()


def role_name(user: User) -> str:
    return user.rol.nombre.upper()


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "cliente_id": user.cliente_id,
        "rol_id": user.rol_id,
        "rol": user.rol.nombre,
        "nombres": user.nombres,
        "apellidos": user.apellidos,
        "nombre": user_full_name(user),
        "correo": user.correo,
        "telefono": user.telefono,
        "activo": user.activo,
        "fecha_creacion": user.fecha_creacion,
        "fecha_actualizacion": user.fecha_actualizacion,
    }


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)

    def authenticate_user(self, correo: str, contrasena: str) -> User:
        user = self.users.get_by_email(correo)
        if user is None or not user.activo or not verify_password(contrasena, user.password_hash):
            logger.info("Inicio de sesion rechazado para correo %s", correo)
            raise AuthenticationError("Correo o contrasena incorrectos.")
        return user

    def login(self, correo: str, contrasena: str) -> dict:
        user = self.authenticate_user(correo, contrasena)
        token = create_access_token(str(user.id), {"rol": user.rol.nombre})
        return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


def authenticate_user(db: Session, correo: str, contrasena: str) -> User | None:
    try:
        return AuthService(db).authenticate_user(correo, contrasena)
    except AuthenticationError:
        return None


def build_login_response(user: User) -> dict:
    token = create_access_token(str(user.id), {"rol": user.rol.nombre})
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}
