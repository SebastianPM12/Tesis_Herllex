from fastapi import APIRouter, Depends

from app.application.analytics.use_cases import GetDashboard
from app.application.ports.analytics_query import AnalyticsQueryPort
from app.application.tickets.commands import Actor
from app.presentation.api.dependencies.analytics import get_analytics_query
from app.presentation.api.dependencies.auth import require_admin, require_roles
from app.domain.users.roles import RoleName
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.dashboard import AdminDashboard, ClientDashboard, SupervisorDashboard, TechnicianDashboard
from app.infrastructure.services.auth_service import role_name


router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _dashboard(user: User, query: AnalyticsQueryPort) -> dict:
    actor = Actor(id=user.id, role=RoleName(role_name(user)), client_id=user.cliente_id)
    return GetDashboard(query).execute(actor)


@router.get("/admin", response_model=AdminDashboard, summary="Dashboard administrador")
def admin_dashboard(
    current_user: User = Depends(require_admin),
    query: AnalyticsQueryPort = Depends(get_analytics_query),
):
    return _dashboard(current_user, query)


@router.get("/tecnico", response_model=TechnicianDashboard, summary="Dashboard tecnico")
def technician_dashboard(
    current_user: User = Depends(require_roles("TECNICO")),
    query: AnalyticsQueryPort = Depends(get_analytics_query),
):
    return _dashboard(current_user, query)


@router.get("/supervisor", response_model=SupervisorDashboard, summary="Dashboard supervisor tecnico")
def supervisor_dashboard(
    current_user: User = Depends(require_roles("SUPERVISOR_TECNICO")),
    query: AnalyticsQueryPort = Depends(get_analytics_query),
):
    return _dashboard(current_user, query)


@router.get("/cliente", response_model=ClientDashboard, summary="Dashboard cliente")
def client_dashboard(
    current_user: User = Depends(require_roles("CLIENTE")),
    query: AnalyticsQueryPort = Depends(get_analytics_query),
):
    return _dashboard(current_user, query)
