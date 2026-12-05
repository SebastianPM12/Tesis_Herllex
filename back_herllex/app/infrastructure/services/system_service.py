from collections.abc import Mapping
from typing import Any

from sqlalchemy.orm import Session

from app.application.exceptions import PermissionDeniedError, ResourceNotFoundError
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.client_repository import ClientRepository
from app.infrastructure.database.repositories.client_system_repository import ClientSystemRepository
from app.infrastructure.database.repositories.system_repository import SystemRepository
from app.infrastructure.services.auth_service import ROLE_ADMIN, ROLE_CLIENTE, ROLE_SUPERVISOR, ROLE_TECNICO, role_name
from app.infrastructure.services.admin_audit_service import audit_snapshot, record_admin_change


def serialize_system(system: System, include_clients: bool = False) -> dict:
    clients = []
    if include_clients:
        clients = [
            {
                "asociacion_id": association.id,
                "cliente_id": association.cliente_id,
                "cliente": association.cliente.razon_social,
                "activo": association.activo,
            }
            for association in sorted(system.cliente_asociaciones, key=lambda item: item.cliente.razon_social)
        ]
    return {
        "id": system.id,
        "nombre": system.nombre,
        "descripcion": system.descripcion,
        "activo": system.activo,
        "fecha_creacion": system.fecha_creacion,
        "clientes": clients,
    }


class SystemService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.systems = SystemRepository(db)
        self.associations = ClientSystemRepository(db)
        self.clients = ClientRepository(db)

    def ensure_can_read_system(self, user: User, system: System) -> None:
        if role_name(user) in {ROLE_ADMIN, ROLE_SUPERVISOR, ROLE_TECNICO}:
            return
        if user.cliente_id is not None and self.associations.client_has_active_system(user.cliente_id, system.id):
            return
        raise PermissionDeniedError("No tienes permiso para consultar este sistema.")

    def list_systems(self, current_user: User) -> list[dict]:
        role = role_name(current_user)
        if role in {ROLE_ADMIN, ROLE_SUPERVISOR, ROLE_TECNICO}:
            systems = self.systems.list_systems()
        else:
            if current_user.cliente_id is None:
                raise PermissionDeniedError("El usuario cliente no tiene empresa asociada.")
            systems = self.systems.list_systems(cliente_id=current_user.cliente_id, only_active=True)
        return [serialize_system(system, include_clients=role == ROLE_ADMIN) for system in systems]

    def list_client_systems(self, client_id: int, current_user: User) -> list[dict]:
        role = role_name(current_user)
        if role != ROLE_ADMIN and not (role == ROLE_CLIENTE and current_user.cliente_id == client_id):
            raise PermissionDeniedError("No tienes permiso para consultar estos sistemas.")
        if self.clients.get_by_id(client_id) is None:
            raise ResourceNotFoundError("Cliente no encontrado.")
        return [
            serialize_system(system, include_clients=role == ROLE_ADMIN)
            for system in self.systems.get_by_client(client_id, only_active=True)
        ]

    def get_system(self, system_id: int, current_user: User) -> dict:
        system = self.systems.get_by_id(system_id)
        if system is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        self.ensure_can_read_system(current_user, system)
        return serialize_system(system, include_clients=role_name(current_user) == ROLE_ADMIN)

    def create_system(self, payload: Mapping[str, Any], *, actor_id: int | None = None) -> dict:
        system = System(**payload)
        try:
            self.systems.add(system)
            record_admin_change(self.db, actor_id=actor_id, action="CREAR", entity=system)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.systems.refresh(system)
        return serialize_system(system, include_clients=True)

    def update_system(self, system_id: int, changes: Mapping[str, Any], *, actor_id: int | None = None) -> dict:
        system = self.systems.get_by_id(system_id)
        if system is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        before = audit_snapshot(system)
        for field, value in changes.items():
            setattr(system, field, value)
        try:
            record_admin_change(self.db, actor_id=actor_id, action="ACTUALIZAR", entity=system, before=before)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.systems.refresh(system)
        return serialize_system(system, include_clients=True)
