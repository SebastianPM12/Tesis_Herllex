from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.infrastructure.database.models.admin_audit import AdminAudit
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.user import User


# Explicit allowlists prevent secrets and internal ORM state from entering audit records.
AUDITED_FIELDS = {
    User: ("nombres", "apellidos", "correo", "telefono", "rol_id", "cliente_id", "activo", "debe_cambiar_password"),
    Client: ("razon_social", "ruc", "correo", "telefono", "direccion", "activo"),
    System: ("nombre", "descripcion", "activo"),
    ClientSystem: ("cliente_id", "sistema_id", "activo"),
}
RESOURCE_NAMES = {User: "USUARIO", Client: "CLIENTE", System: "SISTEMA", ClientSystem: "CLIENTE_SISTEMA"}


def audit_snapshot(entity: User | Client | System | ClientSystem) -> dict:
    return {field: getattr(entity, field) for field in AUDITED_FIELDS[type(entity)]}


def record_admin_change(
    db: Session,
    *,
    actor_id: int | None,
    action: str,
    entity: User | Client | System | ClientSystem,
    before: dict | None = None,
    after: dict | None = None,
) -> None:
    if actor_id is None:
        return  # Data imports and isolated service calls have no authenticated actor.
    db.flush()  # Obtain the new entity ID; both records commit or roll back together.
    if after is None and action not in {"RESTABLECER_PASSWORD", "CAMBIAR_PASSWORD"}:
        after = audit_snapshot(entity)
    if action == "ACTUALIZAR" and before == after:
        return
    db.add(AdminAudit(
        actor_id=actor_id,
        accion=action,
        recurso=RESOURCE_NAMES[type(entity)],
        recurso_id=entity.id,
        antes=before,
        despues=after,
    ))


def list_admin_audit(db: Session, *, page: int, page_size: int, resource: str | None = None) -> dict:
    conditions = [AdminAudit.recurso == resource] if resource else []
    total = db.scalar(select(func.count(AdminAudit.id)).where(*conditions)) or 0
    records = db.scalars(
        select(AdminAudit).options(selectinload(AdminAudit.actor))
        .where(*conditions).order_by(AdminAudit.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "items": [
            {
                "id": row.id,
                "actor_id": row.actor_id,
                "actor_nombre": f"{row.actor.nombres} {row.actor.apellidos}".strip(),
                "accion": row.accion,
                "recurso": row.recurso,
                "recurso_id": row.recurso_id,
                "antes": row.antes,
                "despues": row.despues,
                "fecha": row.fecha,
            }
            for row in records
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }
