from datetime import UTC, tzinfo
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.presentation.api.dependencies.auth import get_current_user
from app.infrastructure.database.models.user import User
from app.presentation.api.schemas.notification import NotificationRead
from app.infrastructure.services.notification_service import NotificationService


router = APIRouter(prefix="/notificaciones", tags=["notificaciones"])


def _database_timezone(db: Session) -> tzinfo:
    # PostgreSQL stores legacy notification creation timestamps as local naive values.
    # Test SQLite stores CURRENT_TIMESTAMP in UTC.
    if db.get_bind().dialect.name == "postgresql":
        return ZoneInfo(str(db.scalar(text("SHOW TIME ZONE"))))
    return UTC


def _notification_read(notification, creation_timezone: tzinfo) -> NotificationRead:
    response = NotificationRead.model_validate(notification)
    return response.model_copy(update={
        "fecha_creacion": response.fecha_creacion.replace(tzinfo=creation_timezone),
        "fecha_lectura": response.fecha_lectura.replace(tzinfo=UTC) if response.fecha_lectura else None,
    })


@router.get("", response_model=list[NotificationRead], summary="Listar notificaciones")
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    leida: bool | None = None,
):
    notifications = NotificationService(db).list_user_notifications(current_user, leida)
    creation_timezone = _database_timezone(db)
    return [_notification_read(item, creation_timezone) for item in notifications]


@router.patch("/leer-todas", summary="Marcar todas las notificaciones como leidas")
def read_all_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"actualizadas": NotificationService(db).mark_all_notifications_as_read(current_user)}


@router.patch("/{notification_id}/leer", response_model=NotificationRead, summary="Marcar notificacion como leida")
def read_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notification = NotificationService(db).mark_notification_as_read(notification_id, current_user)
    return _notification_read(notification, _database_timezone(db))
