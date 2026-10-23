from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.base_repository import BaseRepository


class UserRepository(BaseRepository[User]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, User)

    def get_by_email(self, correo: str) -> User | None:
        return self.db.scalar(select(User).where(User.correo == correo.lower()))

    def email_exists(self, correo: str, exclude_user_id: int | None = None) -> bool:
        query = select(User.id).where(User.correo == correo.lower())
        if exclude_user_id is not None:
            query = query.where(User.id != exclude_user_id)
        return self.db.scalar(query) is not None

    def list_users(self, rol: str | None = None, activo: bool | None = None) -> list[User]:
        query = select(User).order_by(User.fecha_creacion.desc())
        if rol:
            query = query.where(User.rol.has(Role.nombre == rol.upper()))
        if activo is not None:
            query = query.where(User.activo == activo)
        return list(self.db.scalars(query).all())

    def get_technicians(self) -> list[User]:
        query = (
            select(User)
            .where(User.rol.has(Role.nombre == "TECNICO"))
            .order_by(User.nombres.asc(), User.apellidos.asc())
        )
        return list(self.db.scalars(query).all())
