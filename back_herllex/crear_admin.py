from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.database.session import engine
from app.models.user import User


with Session(engine) as db:
    admin = User(
        cliente_id=None,
        rol_id=3,
        nombres="Admin",
        apellidos="Herlles",
        correo="admin@herlles.com",
        password_hash=get_password_hash("Admin123*"),
        activo=True,
    )

    db.add(admin)
    db.commit()

    print("Administrador creado correctamente")