from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.auth import require_admin
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.client import ClientCreate, ClientRead, ClientUpdate
from app.infrastructure.services.client_service import ClientService


router = APIRouter(prefix="/clientes", tags=["clientes"])


@router.get("", response_model=list[ClientRead], summary="Listar clientes")
def list_clients(_: User = Depends(require_admin), db: Session = Depends(get_db), activo: bool | None = None):
    return ClientService(db).list_clients(activo=activo)


@router.post("", response_model=ClientRead, status_code=status.HTTP_201_CREATED, summary="Crear cliente")
def create_client(payload: ClientCreate, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return ClientService(db).create_client(payload.model_dump(), actor_id=current_user.id)


@router.get("/{client_id}", response_model=ClientRead, summary="Obtener cliente")
def get_client(client_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return ClientService(db).get_client(client_id)


@router.put("/{client_id}", response_model=ClientRead, summary="Actualizar cliente")
def update_client(
    client_id: int,
    payload: ClientUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return ClientService(db).update_client(client_id, payload.model_dump(exclude_unset=True), actor_id=current_user.id)
