from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import require_admin, require_roles
from app.models.user import User
from app.schemas.dashboard import AdminDashboard, ClientDashboard, TechnicianDashboard
from app.services.dashboard_service import DashboardService


router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/admin", response_model=AdminDashboard, summary="Dashboard administrador")
def admin_dashboard(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return DashboardService(db).admin_dashboard()


@router.get("/tecnico", response_model=TechnicianDashboard, summary="Dashboard tecnico")
def technician_dashboard(
    current_user: User = Depends(require_roles("TECNICO")),
    db: Session = Depends(get_db),
):
    return DashboardService(db).technician_dashboard(current_user)


@router.get("/cliente", response_model=ClientDashboard, summary="Dashboard cliente")
def client_dashboard(
    current_user: User = Depends(require_roles("CLIENTE")),
    db: Session = Depends(get_db),
):
    return DashboardService(db).client_dashboard(current_user)
