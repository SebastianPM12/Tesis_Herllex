from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.auth import require_admin, require_supervisor_or_admin
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.user import PasswordResetResponse, UserCreate, UserRead, UserUpdate
from app.infrastructure.services.user_service import UserService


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
def list_technicians(_: User = Depends(require_supervisor_or_admin), db: Session = Depends(get_db)):
    return UserService(db).list_technicians()


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED, summary="Crear usuario")
def create_user_endpoint(payload: UserCreate, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserService(db).create_user(payload.model_dump(), actor_id=current_user.id)


@router.post("/{user_id}/restablecer-password", response_model=PasswordResetResponse, summary="Restablecer contrasena")
def reset_user_password_endpoint(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return UserService(db).reset_user_password(user_id, current_user)


@router.get("/{user_id}", response_model=UserRead, summary="Obtener usuario")
def get_user(user_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return UserService(db).get_user(user_id)


@router.put("/{user_id}", response_model=UserRead, summary="Actualizar usuario")
def update_user_endpoint(
    user_id: int,
    payload: UserUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return UserService(db).update_user(user_id, payload.model_dump(exclude_unset=True), actor_id=current_user.id)
