from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import require_admin
from app.models.user import User
from app.schemas.user import UserCreate, UserRead, UserUpdate
from app.services.user_service import UserService


router = APIRouter(prefix="/usuarios", tags=["usuarios"])


@router.get("", response_model=list[UserRead], summary="Listar usuarios")
def list_users(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
    rol: str | None = None,
    activo: bool | None = None,
):
    return UserService(db).list_users(rol=rol, activo=activo)


@router.get("/tecnicos", response_model=list[UserRead], summary="Listar tecnicos")
def list_technicians(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserService(db).list_technicians()


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED, summary="Crear usuario")
def create_user_endpoint(payload: UserCreate, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserService(db).create_user(payload)


@router.get("/{user_id}", response_model=UserRead, summary="Obtener usuario")
def get_user(user_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserService(db).get_user(user_id)


@router.put("/{user_id}", response_model=UserRead, summary="Actualizar usuario")
def update_user_endpoint(
    user_id: int,
    payload: UserUpdate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return UserService(db).update_user(user_id, payload)
