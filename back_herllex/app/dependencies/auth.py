from collections.abc import Callable

import logging

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.exceptions import AuthenticationError, PermissionDeniedError
from app.core.security import decode_access_token
from app.dependencies.database import get_db
from app.models.user import User
from app.repositories.user_repository import UserRepository


security_scheme = HTTPBearer(auto_error=False)
logger = logging.getLogger("herlles.auth")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise AuthenticationError("Token ausente.")

    payload = decode_access_token(credentials.credentials)
    if payload is None or payload.get("sub") is None:
        logger.info("Intento de autenticacion con token invalido.")
        raise AuthenticationError("Token invalido.")

    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError):
        logger.info("Intento de autenticacion con subject invalido.")
        raise AuthenticationError("Token invalido.") from None

    user = UserRepository(db).get_by_id(user_id)
    if user is None or not user.activo:
        raise AuthenticationError("Usuario inactivo o inexistente.")

    return user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    normalized_roles = {role.upper() for role in allowed_roles}

    def checker(current_user: User = Depends(get_current_user)) -> User:
        role_name = current_user.rol.nombre.upper()
        if role_name not in normalized_roles:
            raise PermissionDeniedError("No tienes permisos para esta accion.")
        return current_user

    return checker


require_admin = require_roles("ADMINISTRADOR")
require_technician = require_roles("TECNICO")
require_staff = require_roles("TECNICO", "ADMINISTRADOR")
