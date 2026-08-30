from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.exceptions import RateLimitError
from app.core.rate_limit import login_rate_limiter
from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse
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
def me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)
