from enum import StrEnum

from app.domain.users.roles import RoleName


class TicketStatusName(StrEnum):
    PENDIENTE = "PENDIENTE"
    ASIGNADO = "ASIGNADO"
    EN_PROCESO = "EN_PROCESO"
    RESUELTO = "RESUELTO"
    CERRADO = "CERRADO"


class MlReviewResult(StrEnum):
    VALIDADO = "VALIDADO"
    CORREGIDO = "CORREGIDO"


__all__ = ["RoleName", "TicketStatusName", "MlReviewResult"]
