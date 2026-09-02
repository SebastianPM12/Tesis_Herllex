from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, ConflictError, ResourceNotFoundError
from app.models.client import Client
from app.repositories.client_repository import ClientRepository
from app.schemas.client import ClientCreate, ClientUpdate


class ClientService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.clients = ClientRepository(db)

    def list_clients(self, activo: bool | None = None) -> list[Client]:
        return self.clients.list_clients(activo=activo)

    def get_client(self, client_id: int) -> Client:
        client = self.clients.get_by_id(client_id)
        if client is None:
            raise ResourceNotFoundError("Cliente no encontrado.")
        return client

    def create_client(self, payload: ClientCreate) -> Client:
        if self.clients.ruc_exists(payload.ruc):
            raise ConflictError("El RUC ya esta registrado.")
        client = Client(**payload.model_dump())
        try:
            self.clients.add(client)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.clients.refresh(client)
        return client

    def update_client(self, client_id: int, payload: ClientUpdate) -> Client:
        client = self.get_client(client_id)
        changes = payload.model_dump(exclude_unset=True)
        if "ruc" in changes:
            if changes["ruc"] is None:
                raise BusinessRuleError("El RUC es obligatorio.")
            if self.clients.ruc_exists(changes["ruc"], client.id):
                raise ConflictError("El RUC ya esta registrado.")
        for field, value in changes.items():
            setattr(client, field, value)
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.clients.refresh(client)
        return client
