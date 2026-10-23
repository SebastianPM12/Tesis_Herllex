from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.time import utc_now
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.repositories.base_repository import BaseRepository


class NotificationRepository(BaseRepository[Notification]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, Notification)

    def get_by_user(self, user_id: int, leida: bool | None = None) -> list[Notification]:
        query = select(Notification).where(Notification.usuario_id == user_id)
        if leida is not None:
            query = query.where(Notification.leida == leida)
        return list(self.db.scalars(query.order_by(Notification.fecha_creacion.desc())).all())

    def mark_as_read(self, notification: Notification) -> Notification:
        if not notification.leida:
            notification.leida = True
            notification.fecha_lectura = utc_now()
            self.db.flush()
        return notification

    def mark_all_as_read(self, user_id: int) -> int:
        notifications = self.get_by_user(user_id, leida=False)
        now = utc_now()
        for notification in notifications:
            notification.leida = True
            notification.fecha_lectura = now
        self.db.flush()
        return len(notifications)
