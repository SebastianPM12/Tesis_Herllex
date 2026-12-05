from collections.abc import Mapping
from typing import Any

from sqlalchemy.orm import Session

from app.application.exceptions import BusinessRuleError, ConflictError, ResourceNotFoundError
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.repositories.client_repository import ClientRepository
from app.infrastructure.services.admin_audit_service import audit_snapshot, record_admin_change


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

    def create_client(self, payload: Mapping[str, Any], *, actor_id: int | None = None) -> Client:
        if self.clients.ruc_exists(payload["ruc"]):
            raise ConflictError("El RUC ya esta registrado.")
        client = Client(**payload)
        try:
            self.clients.add(client)
            record_admin_change(self.db, actor_id=actor_id, action="CREAR", entity=client)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.clients.refresh(client)
        return client

    def update_client(self, client_id: int, changes: Mapping[str, Any], *, actor_id: int | None = None) -> Client:
        client = self.get_client(client_id)
        before = audit_snapshot(client)
        if "ruc" in changes:
            if changes["ruc"] is None:
                raise BusinessRuleError("El RUC es obligatorio.")
            if self.clients.ruc_exists(changes["ruc"], client.id):
                raise ConflictError("El RUC ya esta registrado.")
        for field, value in changes.items():
            setattr(client, field, value)
        try:
            record_admin_change(self.db, actor_id=actor_id, action="ACTUALIZAR", entity=client, before=before)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.clients.refresh(client)
        return client
