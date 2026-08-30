from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user, require_admin
from app.models.user import User
from app.schemas.module import ModuleCreate, ModuleRead, ModuleUpdate
from app.services.module_service import ModuleService


router = APIRouter(tags=["modulos"])


@router.get("/sistemas/{system_id}/modulos", response_model=list[ModuleRead], summary="Listar modulos por sistema")
def list_system_modules(system_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return ModuleService(db).list_system_modules(system_id, current_user)


@router.post("/sistemas/{system_id}/modulos", response_model=ModuleRead, status_code=status.HTTP_201_CREATED, summary="Crear modulo")
def create_module(
    system_id: int,
    payload: ModuleCreate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return ModuleService(db).create_module(system_id, payload)


@router.put("/modulos/{module_id}", response_model=ModuleRead, summary="Actualizar modulo")
def update_module(
    module_id: int,
    payload: ModuleUpdate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return ModuleService(db).update_module(module_id, payload)
