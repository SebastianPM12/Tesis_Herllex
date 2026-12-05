import secrets
from collections.abc import Mapping
from typing import Any

from sqlalchemy.orm import Session

from app.application.exceptions import BusinessRuleError, ConflictError, ResourceNotFoundError
from app.infrastructure.security import get_password_hash
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.catalog_repository import CatalogRepository
from app.infrastructure.database.repositories.client_repository import ClientRepository
from app.infrastructure.database.repositories.user_repository import UserRepository
from app.infrastructure.services.auth_service import ROLE_ADMIN, ROLE_SUPERVISOR, ROLE_TECNICO, serialize_user
from app.infrastructure.services.admin_audit_service import audit_snapshot, record_admin_change


TEMPORARY_PASSWORD_BYTES = 18


def generate_temporary_password() -> str:
    return secrets.token_urlsafe(TEMPORARY_PASSWORD_BYTES)


class UserService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.clients = ClientRepository(db)
        self.catalogs = CatalogRepository(db)

    def list_users(self, rol: str | None = None, activo: bool | None = None) -> list[dict]:
        return [serialize_user(user) for user in self.users.list_users(rol=rol, activo=activo)]

    def list_technicians(self) -> list[dict]:
        return [serialize_user(user) for user in self.users.get_technicians()]

    def get_user(self, user_id: int) -> dict:
        user = self.users.get_by_id(user_id)
        if user is None:
            raise ResourceNotFoundError("Usuario no encontrado.")
        return serialize_user(user)

    def create_user(self, payload: Mapping[str, Any], *, actor_id: int | None = None) -> dict:
        self._ensure_unique_email(payload["correo"])
        self._validate_role_client(payload["rol_id"], payload.get("cliente_id"))
        user = User(
            cliente_id=payload.get("cliente_id"),
            rol_id=payload["rol_id"],
            nombres=payload["nombres"],
            apellidos=payload["apellidos"],
            correo=payload["correo"].lower(),
            password_hash=get_password_hash(payload["contrasena"]),
            telefono=payload.get("telefono"),
            activo=payload.get("activo", True),
            debe_cambiar_password=False,
        )
        try:
            self.users.add(user)
            record_admin_change(self.db, actor_id=actor_id, action="CREAR", entity=user)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.users.refresh(user)
        return serialize_user(user)

    def update_user(self, user_id: int, changes: Mapping[str, Any], *, actor_id: int | None = None) -> dict:
        user = self.users.get_by_id(user_id)
        if user is None:
            raise ResourceNotFoundError("Usuario no encontrado.")
        before = audit_snapshot(user)

        new_role_id = changes.get("rol_id", user.rol_id)
        new_cliente_id = changes.get("cliente_id", user.cliente_id)
        self._validate_role_client(new_role_id, new_cliente_id)

        if "correo" in changes and changes["correo"] is not None:
            self._ensure_unique_email(changes["correo"], user.id)
            user.correo = changes["correo"].lower()

        for field in ("cliente_id", "rol_id", "nombres", "apellidos", "telefono", "activo"):
            if field in changes:
                setattr(user, field, changes[field])

        try:
            record_admin_change(self.db, actor_id=actor_id, action="ACTUALIZAR", entity=user, before=before)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.users.refresh(user)
        return serialize_user(user)

    def reset_user_password(self, user_id: int, current_user: User) -> dict[str, str]:
        user = self.users.get_by_id(user_id)
        if user is None:
            raise ResourceNotFoundError("Usuario no encontrado.")
        if user.id == current_user.id:
            raise BusinessRuleError("Usa Mi Perfil para cambiar tu propia contrasena.")

        temporary_password = generate_temporary_password()
        user.password_hash = get_password_hash(temporary_password)
        user.debe_cambiar_password = True

        try:
            record_admin_change(self.db, actor_id=current_user.id, action="RESTABLECER_PASSWORD", entity=user)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        return {
            "mensaje": "Contrasena restablecida correctamente.",
            "password_temporal": temporary_password,
        }

    def _ensure_unique_email(self, correo: str, user_id: int | None = None) -> None:
        if self.users.email_exists(correo, exclude_user_id=user_id):
            raise ConflictError("El correo ya esta registrado.")

    def _validate_role_client(self, rol_id: int, cliente_id: int | None) -> Role:
        role = self.catalogs.roles.get_by_id(rol_id)
        if role is None:
            raise ResourceNotFoundError("Rol no encontrado.")

        if role.nombre.upper() in {ROLE_TECNICO, ROLE_SUPERVISOR, ROLE_ADMIN} and cliente_id is not None:
            raise BusinessRuleError("Los usuarios de Herlles no deben tener cliente_id.")

        if cliente_id is not None and self.clients.get_by_id(cliente_id) is None:
            raise ResourceNotFoundError("Cliente no encontrado.")

        return role
