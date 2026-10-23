from datetime import date

from fastapi import APIRouter, Depends, Query

from app.application.analytics.use_cases import GetReport
from app.application.ports.analytics_query import AnalyticsQueryPort, ReportFilters
from app.application.tickets.commands import Actor
from app.presentation.api.dependencies.analytics import get_analytics_query
from app.presentation.api.dependencies.auth import get_current_user
from app.domain.users.roles import RoleName
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.report import ReportResponse
from app.infrastructure.services.auth_service import role_name


router = APIRouter(prefix="/reportes", tags=["reportes"])


@router.get("", response_model=ReportResponse, summary="Consultar reporte operativo")
def get_report(
    current_user: User = Depends(get_current_user),
    query: AnalyticsQueryPort = Depends(get_analytics_query),
    date_from: date | None = None,
    date_to: date | None = None,
    estado_id: int | None = None,
    prioridad_id: int | None = None,
    categoria_id: int | None = None,
    sistema_id: int | None = None,
    cliente_id: int | None = None,
    tecnico_id: int | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    sort_by: str = Query("fecha_creacion", pattern="^(fecha_creacion|fecha_resolucion|codigo)$"),
    sort_direction: str = Query("desc", pattern="^(asc|desc)$"),
):
    actor = Actor(id=current_user.id, role=RoleName(role_name(current_user)), client_id=current_user.cliente_id)
    return GetReport(query).execute(
        actor,
        ReportFilters(
            date_from=date_from,
            date_to=date_to,
            status_id=estado_id,
            priority_id=prioridad_id,
            category_id=categoria_id,
            system_id=sistema_id,
            client_id=cliente_id,
            technician_id=tecnico_id,
            page=page,
            page_size=page_size,
            sort_by=sort_by,
            sort_direction=sort_direction,
        ),
    )
