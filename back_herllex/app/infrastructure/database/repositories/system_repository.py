from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.system import System
from app.infrastructure.database.repositories.base_repository import BaseRepository


class SystemRepository(BaseRepository[System]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, System)

    def list_systems(self, cliente_id: int | None = None, only_active: bool = False) -> list[System]:
        query = select(System).options(
            selectinload(System.cliente_asociaciones).selectinload(ClientSystem.cliente)
        ).order_by(System.nombre.asc())
        if cliente_id is not None:
            query = query.join(ClientSystem).where(ClientSystem.cliente_id == cliente_id)
        if only_active:
            query = query.where(System.activo.is_(True))
            if cliente_id is not None:
                query = query.where(ClientSystem.activo.is_(True))
        return list(self.db.scalars(query).unique().all())

    def get_by_client(self, client_id: int, only_active: bool = True) -> list[System]:
        return self.list_systems(cliente_id=client_id, only_active=only_active)
