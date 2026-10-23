class AppError(Exception):
    detail = "No se pudo completar la operacion."

    def __init__(self, detail: str | None = None) -> None:
        self.detail = detail if detail is not None else self.detail
        super().__init__(self.detail)


class AuthenticationError(AppError):
    detail = "No autenticado."


class PermissionDeniedError(AppError):
    detail = "No tienes permisos para esta accion."


class ResourceNotFoundError(AppError):
    detail = "Recurso no encontrado."


class ConflictError(AppError):
    detail = "Conflicto de datos."


class RateLimitError(AppError):
    detail = "Demasiados intentos. Intenta nuevamente en unos minutos."


class BusinessRuleError(AppError):
    detail = "La operacion no cumple una regla del negocio."


class ValidationInputError(AppError):
    detail = "Datos de entrada invalidos."


class ConfigurationError(AppError):
    detail = "Configuracion incompleta del sistema."


class ServiceUnavailableError(AppError):
    detail = "Servicio temporalmente no disponible."
