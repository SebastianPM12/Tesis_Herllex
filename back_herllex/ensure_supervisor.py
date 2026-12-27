import os

from sqlalchemy import select

from app.infrastructure.database.session import SessionLocal
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.user import User
from app.infrastructure.services.user_service import UserService


ROLE_NAME = "SUPERVISOR_TECNICO"
DEFAULT_EMAIL = "supervisor.tecnico@herlles.com"


def ensure_supervisor() -> None:
    db = SessionLocal()
    try:
        existing = db.scalar(select(User).join(Role).where(Role.nombre == ROLE_NAME).order_by(User.id))
        if existing is not None:
            print(
                f"Supervisor existente: id={existing.id}, "
                f"nombre={existing.nombres} {existing.apellidos}, activo={existing.activo}."
            )
            return

        temporary_password = os.getenv("SUPERVISOR_TEMPORARY_PASSWORD")
        if not temporary_password:
            raise RuntimeError("Define SUPERVISOR_TEMPORARY_PASSWORD solo para ejecutar este comando.")

        role = db.scalar(select(Role).where(Role.nombre == ROLE_NAME))
        if role is None:
            raise RuntimeError("El rol SUPERVISOR_TECNICO no existe. Ejecuta Alembic antes de continuar.")

        email = os.getenv("SUPERVISOR_EMAIL", DEFAULT_EMAIL).strip().lower()
        created = UserService(db).create_user({
            "cliente_id": None,
            "rol_id": role.id,
            "nombres": "Supervisor",
            "apellidos": "Tecnico",
            "correo": email,
            "telefono": None,
            "activo": True,
            "contrasena": temporary_password,
        })
        user = db.get(User, created["id"])
        if user is None:
            raise RuntimeError("No se pudo recuperar el supervisor creado.")
        user.debe_cambiar_password = True
        db.commit()
        print(f"Supervisor creado: id={user.id}, nombre=Supervisor Tecnico, activo={user.activo}.")
        print("La credencial no se muestra ni se almacena. Debe cambiarse en el primer ingreso.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    ensure_supervisor()
