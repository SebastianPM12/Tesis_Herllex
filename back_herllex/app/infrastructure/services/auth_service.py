import logging
from collections.abc import Mapping
from typing import Any

from sqlalchemy.orm import Session

from app.application.exceptions import AuthenticationError, BusinessRuleError, ConflictError, PermissionDeniedError
from app.infrastructure.security import create_access_token, get_password_hash, verify_password
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.user_repository import UserRepository
from app.infrastructure.services.admin_audit_service import audit_snapshot, record_admin_change
from app.domain.users.roles import RoleName


ROLE_CLIENTE = RoleName.CLIENTE.value
ROLE_TECNICO = RoleName.TECNICO.value
ROLE_SUPERVISOR = RoleName.SUPERVISOR_TECNICO.value
ROLE_ADMIN = RoleName.ADMINISTRADOR.value
logger = logging.getLogger("herlles.auth")


def user_full_name(user: User) -> str:
    return f"{user.nombres} {user.apellidos}".strip()


def role_name(user: User) -> str:
    return user.rol.nombre.upper()


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "cliente_id": user.cliente_id,
        "cliente": user.cliente.razon_social if user.cliente else None,
        "rol_id": user.rol_id,
        "rol": user.rol.nombre,
        "nombres": user.nombres,
        "apellidos": user.apellidos,
        "nombre": user_full_name(user),
        "correo": user.correo,
        "telefono": user.telefono,
        "activo": user.activo,
        "debe_cambiar_password": user.debe_cambiar_password,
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

    def update_current_user(self, current_user: User, changes: Mapping[str, Any]) -> dict:
        before = audit_snapshot(current_user)

        if "correo" in changes and changes["correo"] is not None:
            correo = str(changes["correo"]).strip().lower()
            if self.users.email_exists(correo, exclude_user_id=current_user.id):
                raise ConflictError("El correo ya esta registrado.")
            current_user.correo = correo

        for field in ("nombres", "apellidos"):
            if field in changes and changes[field] is not None:
                setattr(current_user, field, changes[field].strip())

        if "telefono" in changes:
            current_user.telefono = changes["telefono"].strip() if changes["telefono"] else None

        try:
            record_admin_change(self.db, actor_id=current_user.id, action="ACTUALIZAR", entity=current_user, before=before)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.users.refresh(current_user)
        return serialize_user(current_user)

    def change_current_user_password(self, current_user: User, payload: Mapping[str, Any]) -> dict[str, str]:
        if current_user.debe_cambiar_password:
            raise PermissionDeniedError("Debes crear una nueva contrasena antes de continuar.")

        if not verify_password(payload["contrasena_actual"], current_user.password_hash):
            raise BusinessRuleError("La contrasena actual no es correcta.")

        if verify_password(payload["contrasena_nueva"], current_user.password_hash):
            raise BusinessRuleError("La nueva contrasena debe ser diferente de la contrasena actual.")

        current_user.password_hash = get_password_hash(payload["contrasena_nueva"])

        try:
            record_admin_change(self.db, actor_id=current_user.id, action="CAMBIAR_PASSWORD", entity=current_user)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        return {"detail": "Contrasena actualizada correctamente."}

    def complete_required_password_change(self, current_user: User, payload: Mapping[str, Any]) -> dict:
        if not current_user.debe_cambiar_password:
            raise BusinessRuleError("No hay un cambio de contrasena pendiente.")

        if verify_password(payload["contrasena_nueva"], current_user.password_hash):
            raise BusinessRuleError("La nueva contrasena debe ser diferente de la contrasena temporal.")

        current_user.password_hash = get_password_hash(payload["contrasena_nueva"])
        current_user.debe_cambiar_password = False

        try:
            record_admin_change(self.db, actor_id=current_user.id, action="CAMBIAR_PASSWORD", entity=current_user)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.users.refresh(current_user)
        return serialize_user(current_user)


def authenticate_user(db: Session, correo: str, contrasena: str) -> User | None:
    try:
        return AuthService(db).authenticate_user(correo, contrasena)
    except AuthenticationError:
        return None


def build_login_response(user: User) -> dict:
    token = create_access_token(str(user.id), {"rol": user.rol.nombre})
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}
