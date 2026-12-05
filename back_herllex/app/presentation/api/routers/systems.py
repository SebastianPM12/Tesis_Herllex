from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.auth import get_current_user, require_admin
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.client_system import ClientSystemCreate, ClientSystemRead, ClientSystemUpdate
from app.presentation.api.schemas.system import SystemCreate, SystemRead, SystemUpdate
from app.infrastructure.services.client_system_service import ClientSystemService
from app.infrastructure.services.system_service import SystemService


router = APIRouter(tags=["sistemas"])


@router.get("/cliente-sistemas", response_model=list[ClientSystemRead], summary="Listar asociaciones cliente-sistema")
def list_client_system_associations(
    cliente_id: int | None = None,
    sistema_id: int | None = None,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return ClientSystemService(db).list_associations(cliente_id, sistema_id)


@router.post(
    "/cliente-sistemas",
    response_model=ClientSystemRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear asociacion cliente-sistema",
)
def create_client_system_association(
    payload: ClientSystemCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return ClientSystemService(db).create_association(payload.model_dump(), actor_id=current_user.id)


@router.patch(
    "/cliente-sistemas/{association_id}",
    response_model=ClientSystemRead,
    summary="Actualizar asociacion cliente-sistema",
)
def update_client_system_association(
    association_id: int,
    payload: ClientSystemUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return ClientSystemService(db).update_association(association_id, payload.model_dump(), actor_id=current_user.id)


@router.get("/sistemas", response_model=list[SystemRead], summary="Listar sistemas")
def list_systems(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return SystemService(db).list_systems(current_user)


@router.get("/clientes/{client_id}/sistemas", response_model=list[SystemRead], summary="Listar sistemas por cliente")
def list_client_systems(client_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return SystemService(db).list_client_systems(client_id, current_user)


@router.post("/sistemas", response_model=SystemRead, status_code=status.HTTP_201_CREATED, summary="Crear sistema")
def create_system(payload: SystemCreate, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return SystemService(db).create_system(payload.model_dump(), actor_id=current_user.id)


@router.get("/sistemas/{system_id}", response_model=SystemRead, summary="Obtener sistema")
def get_system(system_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return SystemService(db).get_system(system_id, current_user)


@router.put("/sistemas/{system_id}", response_model=SystemRead, summary="Actualizar sistema")
def update_system(
    system_id: int,
    payload: SystemUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return SystemService(db).update_system(system_id, payload.model_dump(exclude_unset=True), actor_id=current_user.id)
