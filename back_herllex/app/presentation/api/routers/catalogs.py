from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.auth import get_current_user
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.category import CategoryRead
from app.presentation.api.schemas.priority import PriorityRead
from app.presentation.api.schemas.role import RoleRead
from app.presentation.api.schemas.ticket_status import TicketStatusRead
from app.infrastructure.services.catalog_service import CatalogService


router = APIRouter(prefix="/catalogos", tags=["catalogos"])


@router.get("/categorias", response_model=list[CategoryRead], summary="Listar categorias")
def list_categories(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return CatalogService(db).list_categories()


@router.get("/roles", response_model=list[RoleRead], summary="Listar roles")
def list_roles(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return CatalogService(db).list_roles()


@router.get("/prioridades", response_model=list[PriorityRead], summary="Listar prioridades")
def list_priorities(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return CatalogService(db).list_priorities()


@router.get("/estados-ticket", response_model=list[TicketStatusRead], summary="Listar estados de ticket")
def list_ticket_statuses(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return CatalogService(db).list_statuses()
