from sqlalchemy.orm import Session

from app.application.exceptions import ResourceNotFoundError
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.notification_repository import NotificationRepository


class NotificationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.notifications = NotificationRepository(db)

    def create_notification(
        self,
        usuario_id: int,
        tipo: str,
        titulo: str,
        mensaje: str,
        ticket_id: int | None = None,
    ) -> Notification:
        notification = Notification(
            usuario_id=usuario_id,
            ticket_id=ticket_id,
            tipo=tipo,
            titulo=titulo,
            mensaje=mensaje,
        )
        return self.notifications.add(notification)

    def list_user_notifications(self, user: User, leida: bool | None = None) -> list[Notification]:
        return self.notifications.get_by_user(user.id, leida)

    def mark_notification_as_read(self, notification_id: int, user: User) -> Notification:
        notification = self.notifications.get_by_id(notification_id)
        if notification is None or notification.usuario_id != user.id:
            raise ResourceNotFoundError("Notificacion no encontrada.")
        try:
            self.notifications.mark_as_read(notification)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.notifications.refresh(notification)
        return notification

    def mark_all_notifications_as_read(self, user: User) -> int:
        try:
            total = self.notifications.mark_all_as_read(user.id)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        return total


def create_notification(
    db: Session,
    usuario_id: int,
    tipo: str,
    titulo: str,
    mensaje: str,
    ticket_id: int | None = None,
) -> Notification:
    return NotificationService(db).create_notification(usuario_id, tipo, titulo, mensaje, ticket_id)


def list_user_notifications(db: Session, user: User, leida: bool | None = None) -> list[Notification]:
    return NotificationService(db).list_user_notifications(user, leida)


def mark_notification_as_read(db: Session, notification_id: int, user: User) -> Notification:
    return NotificationService(db).mark_notification_as_read(notification_id, user)


def mark_all_notifications_as_read(db: Session, user: User) -> int:
    return NotificationService(db).mark_all_notifications_as_read(user)
