from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.exceptions import RateLimitError
from app.core.rate_limit import login_rate_limiter
from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user, get_current_user_allow_password_change
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    PasswordChangeRequest,
    PasswordChangeResponse,
    ProfileUpdateRequest,
    RequiredPasswordChangeRequest,
    TokenResponse,
)
from app.schemas.user import UserRead
from app.services.auth_service import AuthService, serialize_user


router = APIRouter(prefix="/auth", tags=["auth"])


def login_rate_limit_key(request: Request, correo: str) -> str:
    client_host = request.client.host if request.client else "unknown"
    return f"{client_host}:{correo.lower()}"


@router.post("/login", response_model=TokenResponse, summary="Iniciar sesion")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    key = login_rate_limit_key(request, payload.correo)
    if not login_rate_limiter.hit(key):
        raise RateLimitError()

    response = AuthService(db).login(payload.correo, payload.contrasena)
    login_rate_limiter.reset(key)
    return response


@router.get("/me", response_model=UserRead, summary="Obtener usuario autenticado")
def me(current_user: User = Depends(get_current_user_allow_password_change)):
    return serialize_user(current_user)


@router.patch("/me", response_model=UserRead, summary="Actualizar perfil propio")
def update_me(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AuthService(db).update_current_user(current_user, payload)


@router.patch("/me/password", response_model=PasswordChangeResponse, summary="Cambiar contrasena propia")
def change_my_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return AuthService(db).change_current_user_password(current_user, payload)


@router.patch("/me/required-password", response_model=UserRead, summary="Completar cambio obligatorio de contrasena")
def complete_required_password_change(
    payload: RequiredPasswordChangeRequest,
    current_user: User = Depends(get_current_user_allow_password_change),
    db: Session = Depends(get_db),
):
    return AuthService(db).complete_required_password_change(current_user, payload)