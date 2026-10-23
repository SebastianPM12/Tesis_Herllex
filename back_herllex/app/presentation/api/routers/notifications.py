from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.auth import get_current_user
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.notification import NotificationRead
from app.infrastructure.services.notification_service import NotificationService


router = APIRouter(prefix="/notificaciones", tags=["notificaciones"])


@router.get("", response_model=list[NotificationRead], summary="Listar notificaciones")
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    leida: bool | None = None,
):
    return NotificationService(db).list_user_notifications(current_user, leida)


@router.patch("/leer-todas", summary="Marcar todas las notificaciones como leidas")
def read_all_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"actualizadas": NotificationService(db).mark_all_notifications_as_read(current_user)}


@router.patch("/{notification_id}/leer", response_model=NotificationRead, summary="Marcar notificacion como leida")
def read_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return NotificationService(db).mark_notification_as_read(notification_id, current_user)
