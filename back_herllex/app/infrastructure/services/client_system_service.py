from collections.abc import Mapping
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.application.exceptions import ConflictError, ResourceNotFoundError
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.repositories.client_repository import ClientRepository
from app.infrastructure.database.repositories.client_system_repository import ClientSystemRepository
from app.infrastructure.database.repositories.system_repository import SystemRepository
from app.infrastructure.services.admin_audit_service import audit_snapshot, record_admin_change


def serialize_client_system(association: ClientSystem) -> dict:
    return {
        "id": association.id,
        "cliente_id": association.cliente_id,
        "cliente": association.cliente.razon_social,
        "sistema_id": association.sistema_id,
        "sistema": association.sistema.nombre,
        "activo": association.activo,
        "fecha_creacion": association.fecha_creacion,
    }


class ClientSystemService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.associations = ClientSystemRepository(db)
        self.clients = ClientRepository(db)
        self.systems = SystemRepository(db)

    def list_associations(
        self,
        client_id: int | None = None,
        system_id: int | None = None,
    ) -> list[dict]:
        return [
            serialize_client_system(item)
            for item in self.associations.list_associations(client_id, system_id)
        ]

    def create_association(self, payload: Mapping[str, Any], *, actor_id: int | None = None) -> dict:
        if self.clients.get_by_id(payload["cliente_id"]) is None:
            raise ResourceNotFoundError("Cliente no encontrado.")
        if self.systems.get_by_id(payload["sistema_id"]) is None:
            raise ResourceNotFoundError("Sistema no encontrado.")
        if self.associations.get_by_pair(payload["cliente_id"], payload["sistema_id"]) is not None:
            raise ConflictError("El cliente ya esta asociado a este sistema.")

        association = ClientSystem(**payload)
        try:
            self.associations.add(association)
            record_admin_change(self.db, actor_id=actor_id, action="CREAR", entity=association)
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            raise ConflictError("El cliente ya esta asociado a este sistema.") from None
        except Exception:
            self.db.rollback()
            raise
        self.associations.refresh(association)
        return serialize_client_system(association)

    def update_association(self, association_id: int, changes: Mapping[str, Any], *, actor_id: int | None = None) -> dict:
        association = self.associations.get_by_id(association_id)
        if association is None:
            raise ResourceNotFoundError("Asociacion cliente-sistema no encontrada.")
        before = audit_snapshot(association)
        association.activo = changes["activo"]
        try:
            record_admin_change(self.db, actor_id=actor_id, action="ACTUALIZAR", entity=association, before=before)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.associations.refresh(association)
        return serialize_client_system(association)
