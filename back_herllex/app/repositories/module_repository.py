from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.module import Module
from app.repositories.base_repository import BaseRepository


class ModuleRepository(BaseRepository[Module]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, Module)

    def get_by_system(self, system_id: int) -> list[Module]:
        query = select(Module).where(Module.sistema_id == system_id).order_by(Module.nombre.asc())
        return list(self.db.scalars(query).all())
