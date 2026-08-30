from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.models.module import Module
from app.models.user import User
from app.repositories.module_repository import ModuleRepository
from app.repositories.system_repository import SystemRepository
from app.schemas.module import ModuleCreate, ModuleUpdate
from app.services.system_service import SystemService


def serialize_module(module: Module) -> dict:
    return {
        "id": module.id,
        "sistema_id": module.sistema_id,
        "sistema": module.sistema.nombre if module.sistema else None,
        "nombre": module.nombre,
        "descripcion": module.descripcion,
        "activo": module.activo,
    }


class ModuleService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.modules = ModuleRepository(db)
        self.systems = SystemRepository(db)
        self.system_service = SystemService(db)

    def list_system_modules(self, system_id: int, current_user: User) -> list[dict]:
        system = self.systems.get_by_id(system_id)
        if system is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        self.system_service.ensure_can_read_system(current_user, system)
        return [serialize_module(module) for module in self.modules.get_by_system(system_id)]

    def create_module(self, system_id: int, payload: ModuleCreate) -> dict:
        if self.systems.get_by_id(system_id) is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        module = Module(sistema_id=system_id, **payload.model_dump())
        try:
            self.modules.add(module)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.modules.refresh(module)
        return serialize_module(module)

    def update_module(self, module_id: int, payload: ModuleUpdate) -> dict:
        module = self.modules.get_by_id(module_id)
        if module is None:
            raise ResourceNotFoundError("Modulo no encontrado.")
        changes = payload.model_dump(exclude_unset=True)
        if "sistema_id" in changes and changes["sistema_id"] is not None and self.systems.get_by_id(changes["sistema_id"]) is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        for field, value in changes.items():
            setattr(module, field, value)
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.modules.refresh(module)
        return serialize_module(module)
