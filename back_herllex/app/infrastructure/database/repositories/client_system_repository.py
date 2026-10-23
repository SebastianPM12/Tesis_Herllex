from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.system import System
from app.infrastructure.database.repositories.base_repository import BaseRepository


class ClientSystemRepository(BaseRepository[ClientSystem]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, ClientSystem)

    def get_by_pair(self, client_id: int, system_id: int) -> ClientSystem | None:
        return self.db.scalar(
            select(ClientSystem).where(
                ClientSystem.cliente_id == client_id,
                ClientSystem.sistema_id == system_id,
            )
        )

    def client_has_active_system(self, client_id: int, system_id: int) -> bool:
        return (
            self.db.scalar(
                select(ClientSystem.id)
                .join(System, ClientSystem.sistema_id == System.id)
                .where(
                    ClientSystem.cliente_id == client_id,
                    ClientSystem.sistema_id == system_id,
                    ClientSystem.activo.is_(True),
                    System.activo.is_(True),
                )
            )
            is not None
        )

    def list_associations(
        self,
        client_id: int | None = None,
        system_id: int | None = None,
    ) -> list[ClientSystem]:
        query = (
            select(ClientSystem)
            .options(
                selectinload(ClientSystem.cliente),
                selectinload(ClientSystem.sistema),
            )
            .order_by(ClientSystem.id.asc())
        )
        if client_id is not None:
            query = query.where(ClientSystem.cliente_id == client_id)
        if system_id is not None:
            query = query.where(ClientSystem.sistema_id == system_id)
        return list(self.db.scalars(query).all())
