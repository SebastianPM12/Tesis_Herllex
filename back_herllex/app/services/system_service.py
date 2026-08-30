from sqlalchemy.orm import Session

from app.core.exceptions import PermissionDeniedError, ResourceNotFoundError
from app.models.system import System
from app.models.user import User
from app.repositories.client_repository import ClientRepository
from app.repositories.system_repository import SystemRepository
from app.schemas.system import SystemCreate, SystemUpdate
from app.services.auth_service import ROLE_ADMIN, ROLE_TECNICO, role_name


def serialize_system(system: System) -> dict:
    return {
        "id": system.id,
        "cliente_id": system.cliente_id,
        "cliente": system.cliente.razon_social if system.cliente else None,
        "nombre": system.nombre,
        "descripcion": system.descripcion,
        "activo": system.activo,
        "fecha_creacion": system.fecha_creacion,
    }


class SystemService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.systems = SystemRepository(db)
        self.clients = ClientRepository(db)

    def ensure_can_read_system(self, user: User, system: System) -> None:
        if role_name(user) in {ROLE_ADMIN, ROLE_TECNICO}:
            return
        if user.cliente_id == system.cliente_id:
            return
        raise PermissionDeniedError("No tienes permiso para consultar este sistema.")

    def list_systems(self, current_user: User) -> list[dict]:
        if role_name(current_user) in {ROLE_ADMIN, ROLE_TECNICO}:
            systems = self.systems.list_systems()
        else:
            if current_user.cliente_id is None:
                raise PermissionDeniedError("El usuario cliente no tiene empresa asociada.")
            systems = self.systems.list_systems(cliente_id=current_user.cliente_id, only_active=True)
        return [serialize_system(system) for system in systems]

    def list_client_systems(self, client_id: int, current_user: User) -> list[dict]:
        if role_name(current_user) not in {ROLE_ADMIN, ROLE_TECNICO} and current_user.cliente_id != client_id:
            raise PermissionDeniedError("No tienes permiso para consultar estos sistemas.")
        if self.clients.get_by_id(client_id) is None:
            raise ResourceNotFoundError("Cliente no encontrado.")
        return [serialize_system(system) for system in self.systems.get_by_client(client_id)]

    def get_system(self, system_id: int, current_user: User) -> dict:
        system = self.systems.get_by_id(system_id)
        if system is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        self.ensure_can_read_system(current_user, system)
        return serialize_system(system)

    def create_system(self, payload: SystemCreate) -> dict:
        if self.clients.get_by_id(payload.cliente_id) is None:
            raise ResourceNotFoundError("Cliente no encontrado.")
        system = System(**payload.model_dump())
        try:
            self.systems.add(system)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.systems.refresh(system)
        return serialize_system(system)

    def update_system(self, system_id: int, payload: SystemUpdate) -> dict:
        system = self.systems.get_by_id(system_id)
        if system is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        changes = payload.model_dump(exclude_unset=True)
        if "cliente_id" in changes and changes["cliente_id"] is not None and self.clients.get_by_id(changes["cliente_id"]) is None:
            raise ResourceNotFoundError("Cliente no encontrado.")
        for field, value in changes.items():
            setattr(system, field, value)
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.systems.refresh(system)
        return serialize_system(system)
