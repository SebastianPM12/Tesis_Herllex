import logging

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse


logger = logging.getLogger("herlles.api")


class AppError(Exception):
    status_code = status.HTTP_400_BAD_REQUEST
    detail = "No se pudo completar la operacion."

    def __init__(self, detail: str | None = None, status_code: int | None = None) -> None:
        if detail is not None:
            self.detail = detail
        if status_code is not None:
            self.status_code = status_code


class AuthenticationError(AppError):
    status_code = status.HTTP_401_UNAUTHORIZED
    detail = "No autenticado."


class PermissionDeniedError(AppError):
    status_code = status.HTTP_403_FORBIDDEN
    detail = "No tienes permisos para esta accion."


class ResourceNotFoundError(AppError):
    status_code = status.HTTP_404_NOT_FOUND
    detail = "Recurso no encontrado."


class ConflictError(AppError):
    status_code = status.HTTP_409_CONFLICT
    detail = "Conflicto de datos."


class RateLimitError(AppError):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    detail = "Demasiados intentos. Intenta nuevamente en unos minutos."


class BusinessRuleError(AppError):
    status_code = status.HTTP_400_BAD_REQUEST
    detail = "La operacion no cumple una regla del negocio."


class ValidationInputError(AppError):
    status_code = 422
    detail = "Datos de entrada invalidos."


class ConfigurationError(AppError):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    detail = "Configuracion incompleta del sistema."


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(Exception)
    async def unexpected_error_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Error inesperado en %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Error interno del servidor."},
        )
