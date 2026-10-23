from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.database.models.client import Client
from app.infrastructure.database.repositories.base_repository import BaseRepository


class ClientRepository(BaseRepository[Client]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, Client)

    def get_by_ruc(self, ruc: str) -> Client | None:
        return self.db.scalar(select(Client).where(Client.ruc == ruc))

    def ruc_exists(self, ruc: str, exclude_client_id: int | None = None) -> bool:
        query = select(Client.id).where(Client.ruc == ruc)
        if exclude_client_id is not None:
            query = query.where(Client.id != exclude_client_id)
        return self.db.scalar(query) is not None

    def list_clients(self, activo: bool | None = None) -> list[Client]:
        query = select(Client).order_by(Client.razon_social.asc())
        if activo is not None:
            query = query.where(Client.activo == activo)
        return list(self.db.scalars(query).all())
