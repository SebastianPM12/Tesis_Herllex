from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.infrastructure.database.models.user import User
from app.infrastructure.services.admin_audit_service import list_admin_audit
from app.presentation.api.dependencies.auth import require_admin
from app.presentation.api.dependencies.database import get_db
from app.presentation.api.schemas.admin_audit import AdminAuditPage


router = APIRouter(prefix="/auditoria", tags=["auditoria"])


@router.get("", response_model=AdminAuditPage, summary="Consultar trazabilidad administrativa")
def get_admin_audit(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    recurso: Literal["USUARIO", "CLIENTE", "SISTEMA", "CLIENTE_SISTEMA"] | None = None,
):
    return list_admin_audit(db, page=page, page_size=page_size, resource=recurso)
