from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.security import get_password_hash
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User


ROLES = ["CLIENTE", "TECNICO", "SUPERVISOR_TECNICO", "ADMINISTRADOR"]
CATEGORIES = [
    ("ERROR", "Falla o comportamiento incorrecto del sistema."),
    ("CONSULTA", "Pregunta funcional o tecnica."),
    ("REQUERIMIENTO", "Nueva necesidad o mejora solicitada."),
    ("CONFIGURACION", "Ajuste de parametros, accesos o entorno."),
    ("MEJORA", "Optimizacion de una funcionalidad existente."),
    ("SEGURIDAD", "Incidente o consulta relacionada con seguridad."),
    ("RENDIMIENTO", "Problema de velocidad, capacidad o rendimiento."),
    ("DOCUMENTACION", "Solicitud o correccion de documentacion."),
]
PRIORITIES = [("BAJA", 1), ("MEDIA", 2), ("ALTA", 3), ("CRITICA", 4)]
STATUSES = [("PENDIENTE", 1), ("ASIGNADO", 2), ("EN_PROCESO", 3), ("RESUELTO", 4), ("CERRADO", 5)]


def get_or_create_role(db: Session, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.nombre == name))
    if role:
        return role
    role = Role(nombre=name)
    db.add(role)
    db.flush()
    return role


def seed_catalogs(db: Session) -> dict[str, Role]:
    roles = {name: get_or_create_role(db, name) for name in ROLES}

    for name, description in CATEGORIES:
        if db.scalar(select(Category).where(Category.nombre == name)) is None:
            db.add(Category(nombre=name, descripcion=description, activo=True))

    for name, level in PRIORITIES:
        if db.scalar(select(Priority).where(Priority.nombre == name)) is None:
            db.add(Priority(nombre=name, nivel=level))

    for name, order in STATUSES:
        if db.scalar(select(TicketStatus).where(TicketStatus.nombre == name)) is None:
            db.add(TicketStatus(nombre=name, orden=order))

    db.flush()
    return roles


def get_or_create_client(db: Session) -> Client:
    client = db.scalar(select(Client).where(Client.ruc == "20600000001"))
    if client:
        return client
    client = Client(
        razon_social="Andes Motors S.A.C.",
        ruc="20600000001",
        correo="soporte@andesmotors.com",
        telefono="987654321",
        direccion="Av. Principal 123",
        activo=True,
    )
    db.add(client)
    db.flush()
    return client


def get_or_create_system(db: Session) -> System:
    system = db.scalar(select(System).where(System.nombre == "Sistema Automotriz"))
    if system:
        return system
    system = System(
        nombre="Sistema Automotriz",
        descripcion="Plataforma operativa para ventas, inventario y servicios.",
        activo=True,
    )
    db.add(system)
    db.flush()
    return system


def associate_client_system(db: Session, client: Client, system: System) -> None:
    association = db.scalar(
        select(ClientSystem).where(
            ClientSystem.cliente_id == client.id,
            ClientSystem.sistema_id == system.id,
        )
    )
    if association is None:
        db.add(ClientSystem(cliente_id=client.id, sistema_id=system.id, activo=True))


def get_or_create_user(
    db: Session,
    correo: str,
    nombres: str,
    apellidos: str,
    role: Role,
    cliente_id: int | None = None,
) -> User:
    user = db.scalar(select(User).where(User.correo == correo))
    if user:
        return user
    user = User(
        cliente_id=cliente_id,
        rol_id=role.id,
        nombres=nombres,
        apellidos=apellidos,
        correo=correo,
        password_hash=get_password_hash("123456"),
        telefono=None,
        activo=True,
    )
    db.add(user)
    db.flush()
    return user


def seed_development_data() -> None:
    db = SessionLocal()
    try:
        roles = seed_catalogs(db)
        client = get_or_create_client(db)
        system = get_or_create_system(db)
        associate_client_system(db, client, system)
        get_or_create_user(db, "admin@herlles.com", "Osmar", "Herlles", roles["ADMINISTRADOR"])
        get_or_create_user(db, "tecnico@herlles.com", "Daniel", "Quispe", roles["TECNICO"])
        get_or_create_user(db, "cliente@demo.com", "Mariana", "Salazar", roles["CLIENTE"], cliente_id=client.id)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    seed_development_data()
    print("Seed de desarrollo completado.")
