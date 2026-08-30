from datetime import date

from sqlalchemy import false, func, or_, select, text
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.client import Client
from app.models.priority import Priority
from app.models.system import System
from app.models.ticket import Ticket
from app.models.ticket_status import TicketStatus
from app.models.user import User
from app.repositories.base_repository import BaseRepository
from app.repositories.catalog_repository import CatalogRepository


class TicketRepository(BaseRepository[Ticket]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, Ticket)
        self.catalogs = CatalogRepository(db)

    def lock_code_sequence(self, year: int) -> None:
        bind = self.db.get_bind()
        if bind.dialect.name == "postgresql":
            self.db.execute(text("SELECT pg_advisory_xact_lock(:lock_id)"), {"lock_id": year})

    def get_last_code_for_year(self, year: int) -> str | None:
        prefix = f"INC-{year}-"
        return self.db.scalar(
            select(Ticket.codigo)
            .where(Ticket.codigo.like(f"{prefix}%"))
            .order_by(Ticket.codigo.desc())
            .limit(1)
        )

    def get_by_code(self, code: str) -> Ticket | None:
        return self.db.scalar(select(Ticket).where(Ticket.codigo == code))

    def get_filtered_tickets(
        self,
        *,
        page: int,
        page_size: int,
        creator_id: int | None = None,
        technician_id: int | None = None,
        estado: str | None = None,
        prioridad: str | None = None,
        categoria: str | None = None,
        cliente: str | None = None,
        sistema: str | None = None,
        tecnico: str | None = None,
        fecha: date | None = None,
        texto: str | None = None,
    ) -> tuple[list[Ticket], int]:
        query = select(Ticket)

        if creator_id is not None:
            query = query.where(Ticket.usuario_creador_id == creator_id)
        if technician_id is not None:
            query = query.where(Ticket.tecnico_asignado_id == technician_id)

        if estado:
            status_row = self.catalogs.get_named_record(TicketStatus, estado)
            query = query.where(Ticket.estado_id == status_row.id if status_row else false())

        if prioridad:
            priority_row = self.catalogs.get_named_record(Priority, prioridad)
            if priority_row:
                query = query.where(
                    or_(Ticket.prioridad_final_id == priority_row.id, Ticket.prioridad_sugerida_id == priority_row.id)
                )
            else:
                query = query.where(false())

        if categoria:
            category_row = self.catalogs.get_named_record(Category, categoria)
            if category_row:
                query = query.where(
                    or_(Ticket.categoria_final_id == category_row.id, Ticket.categoria_predicha_id == category_row.id)
                )
            else:
                query = query.where(false())

        if cliente:
            if cliente.isdigit():
                query = query.where(Ticket.cliente_id == int(cliente))
            else:
                pattern = f"%{cliente}%"
                query = query.where(Ticket.cliente.has(or_(Client.razon_social.ilike(pattern), Client.ruc.ilike(pattern))))

        if sistema:
            if sistema.isdigit():
                query = query.where(Ticket.sistema_id == int(sistema))
            else:
                query = query.where(Ticket.sistema.has(System.nombre.ilike(f"%{sistema}%")))

        if tecnico:
            if tecnico.isdigit():
                query = query.where(Ticket.tecnico_asignado_id == int(tecnico))
            else:
                pattern = f"%{tecnico}%"
                query = query.where(
                    Ticket.tecnico.has(or_(User.nombres.ilike(pattern), User.apellidos.ilike(pattern), User.correo.ilike(pattern)))
                )

        if fecha:
            query = query.where(func.date(Ticket.fecha_creacion) == fecha)

        if texto:
            pattern = f"%{texto}%"
            query = query.where(or_(Ticket.codigo.ilike(pattern), Ticket.titulo.ilike(pattern), Ticket.descripcion.ilike(pattern)))

        total = self.db.scalar(select(func.count()).select_from(query.subquery())) or 0
        tickets = self.db.scalars(
            query.order_by(Ticket.fecha_creacion.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()
        return list(tickets), total

    def list_for_dashboard(self) -> list[Ticket]:
        return list(self.db.scalars(select(Ticket)).all())

    def list_by_creator(self, user_id: int, limit: int | None = None) -> list[Ticket]:
        query = select(Ticket).where(Ticket.usuario_creador_id == user_id).order_by(Ticket.fecha_creacion.desc())
        if limit is not None:
            query = query.limit(limit)
        return list(self.db.scalars(query).all())

    def list_by_technician(self, user_id: int, limit: int | None = None) -> list[Ticket]:
        query = select(Ticket).where(Ticket.tecnico_asignado_id == user_id).order_by(Ticket.fecha_creacion.desc())
        if limit is not None:
            query = query.limit(limit)
        return list(self.db.scalars(query).all())
