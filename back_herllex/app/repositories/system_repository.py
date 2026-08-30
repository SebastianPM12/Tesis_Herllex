from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.system import System
from app.repositories.base_repository import BaseRepository


class SystemRepository(BaseRepository[System]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, System)

    def list_systems(self, cliente_id: int | None = None, only_active: bool = False) -> list[System]:
        query = select(System).order_by(System.nombre.asc())
        if cliente_id is not None:
            query = query.where(System.cliente_id == cliente_id)
        if only_active:
            query = query.where(System.activo == True)  # noqa: E712
        return list(self.db.scalars(query).all())

    def get_by_client(self, client_id: int) -> list[System]:
        return self.list_systems(cliente_id=client_id)
