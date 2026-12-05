"""Create an administrator or set a temporary password after a local restore."""

from getpass import getpass

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import select

from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.user import User
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.security import get_password_hash


def main() -> None:
    email_input = input("Correo del administrador: ").strip().lower()
    try:
        email = validate_email(email_input, check_deliverability=False).normalized
    except EmailNotValidError as exc:
        raise SystemExit("Correo no valido.") from exc

    password = getpass("Contrasena temporal nueva: ")
    confirmation = getpass("Repite la contrasena: ")
    if password != confirmation or not 6 <= len(password) <= 128:
        raise SystemExit("Las contrasenas deben coincidir y tener entre 6 y 128 caracteres.")

    with SessionLocal() as db:
        role = db.scalar(select(Role).where(Role.nombre == "ADMINISTRADOR"))
        if role is None:
            raise SystemExit("Falta el rol ADMINISTRADOR. Aplica las migraciones primero.")

        user = db.scalar(select(User).where(User.correo == email))
        if user is not None and user.rol_id != role.id:
            raise SystemExit("El correo corresponde a otro rol; no se cambio la cuenta.")
        if user is not None and not user.activo:
            raise SystemExit("La cuenta administradora esta inactiva; no se modifico.")

        if user is None:
            nombres = input("Nombres: ").strip()
            apellidos = input("Apellidos: ").strip()
            if not 2 <= len(nombres) <= 100 or not 2 <= len(apellidos) <= 100:
                raise SystemExit("Nombres y apellidos deben tener entre 2 y 100 caracteres.")
            user = User(
                cliente_id=None,
                rol_id=role.id,
                nombres=nombres,
                apellidos=apellidos,
                correo=email,
                activo=True,
            )
            db.add(user)

        user.password_hash = get_password_hash(password)
        user.debe_cambiar_password = True
        db.commit()

    print("Cuenta administradora lista. Cambia la contrasena al iniciar sesion.")


if __name__ == "__main__":
    main()
