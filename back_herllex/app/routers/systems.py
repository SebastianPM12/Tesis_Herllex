from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user, require_admin
from app.models.user import User
from app.schemas.system import SystemCreate, SystemRead, SystemUpdate
from app.services.system_service import SystemService


router = APIRouter(tags=["sistemas"])


@router.get("/sistemas", response_model=list[SystemRead], summary="Listar sistemas")
def list_systems(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return SystemService(db).list_systems(current_user)


@router.get("/clientes/{client_id}/sistemas", response_model=list[SystemRead], summary="Listar sistemas por cliente")
def list_client_systems(client_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return SystemService(db).list_client_systems(client_id, current_user)


@router.post("/sistemas", response_model=SystemRead, status_code=status.HTTP_201_CREATED, summary="Crear sistema")
def create_system(payload: SystemCreate, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return SystemService(db).create_system(payload)


@router.get("/sistemas/{system_id}", response_model=SystemRead, summary="Obtener sistema")
def get_system(system_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return SystemService(db).get_system(system_id, current_user)


@router.put("/sistemas/{system_id}", response_model=SystemRead, summary="Actualizar sistema")
def update_system(
    system_id: int,
    payload: SystemUpdate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return SystemService(db).update_system(system_id, payload)
