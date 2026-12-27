from datetime import date

from sqlalchemy import false, func, or_, select, text
from sqlalchemy.orm import Session, selectinload

from app.application.analytics.definitions import ACTIVE_STATUSES, RESOLUTION_STATUSES
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.base_repository import BaseRepository
from app.infrastructure.database.repositories.catalog_repository import CatalogRepository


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
        scope_client_id: int | None = None,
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
        if scope_client_id is not None:
            query = query.where(Ticket.cliente_id == scope_client_id)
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

    def _dashboard_scope_filters(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list:
        filters = [Ticket.es_historico.is_(False)]
        if creator_id is not None:
            filters.append(Ticket.usuario_creador_id == creator_id)
        if technician_id is not None:
            filters.append(Ticket.tecnico_asignado_id == technician_id)
        if client_id is not None:
            filters.append(Ticket.cliente_id == client_id)
        return filters

    def _dashboard_ticket_options(self):
        return (
            selectinload(Ticket.cliente),
            selectinload(Ticket.sistema),
            selectinload(Ticket.categoria_predicha),
            selectinload(Ticket.categoria_final),
            selectinload(Ticket.prioridad_sugerida),
            selectinload(Ticket.prioridad_final),
            selectinload(Ticket.tecnico),
            selectinload(Ticket.tecnico_sugerido),
            selectinload(Ticket.estado),
            selectinload(Ticket.usuario_creador),
        )

    def count_dashboard_tickets(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> int:
        return self.db.scalar(
            select(func.count(Ticket.id)).where(*self._dashboard_scope_filters(creator_id, technician_id, client_id))
        ) or 0

    def count_by_status(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list[tuple[str, int]]:
        total = func.count(Ticket.id)
        rows = self.db.execute(
            select(TicketStatus.nombre, total)
            .select_from(Ticket)
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(*self._dashboard_scope_filters(creator_id, technician_id, client_id))
            .group_by(TicketStatus.nombre)
            .order_by(total.desc(), TicketStatus.nombre.asc())
        ).all()
        return [(name, int(count)) for name, count in rows]

    def count_by_final_category(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list[tuple[str, int]]:
        label = func.coalesce(Category.nombre, "SIN CLASIFICAR")
        total = func.count(Ticket.id)
        rows = self.db.execute(
            select(label, total)
            .select_from(Ticket)
            .outerjoin(Category, Ticket.categoria_final_id == Category.id)
            .where(*self._dashboard_scope_filters(creator_id, technician_id, client_id))
            .group_by(label)
            .order_by(total.desc())
        ).all()
        return [(name, int(count)) for name, count in rows]

    def count_by_final_priority(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
        statuses: tuple[str, ...] | None = None,
    ) -> list[tuple[str, int]]:
        label = func.coalesce(Priority.nombre, "SIN DEFINIR")
        total = func.count(Ticket.id)
        query = (
            select(label, total)
            .select_from(Ticket)
            .outerjoin(Priority, Ticket.prioridad_final_id == Priority.id)
            .where(*self._dashboard_scope_filters(creator_id, technician_id, client_id))
            .group_by(label)
            .order_by(total.desc())
        )
        if statuses is not None:
            query = query.join(TicketStatus, Ticket.estado_id == TicketStatus.id).where(TicketStatus.nombre.in_(statuses))
        rows = self.db.execute(query).all()
        return [(name, int(count)) for name, count in rows]

    def count_critical_final_priority(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> int:
        return self.db.scalar(
            select(func.count(Ticket.id))
            .select_from(Ticket)
            .join(Priority, Ticket.prioridad_final_id == Priority.id)
            .where(Priority.nombre == "CRITICA", *self._dashboard_scope_filters(creator_id, technician_id, client_id))
        ) or 0

    def count_by_client(self) -> list[tuple[str, int]]:
        total = func.count(Ticket.id)
        rows = self.db.execute(
            select(Client.razon_social, total)
            .select_from(Ticket)
            .join(Client, Ticket.cliente_id == Client.id)
            .group_by(Client.razon_social)
            .order_by(total.desc(), Client.razon_social.asc())
        ).all()
        return [(name, int(count)) for name, count in rows]

    def count_by_system(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list[tuple[str, int]]:
        total = func.count(Ticket.id)
        rows = self.db.execute(
            select(System.nombre, total)
            .select_from(Ticket)
            .join(System, Ticket.sistema_id == System.id)
            .where(*self._dashboard_scope_filters(creator_id, technician_id, client_id))
            .group_by(System.nombre)
            .order_by(total.desc(), System.nombre.asc())
        ).all()
        return [(name, int(count)) for name, count in rows]

    def count_by_technician(self) -> list[tuple[str, int]]:
        total = func.count(Ticket.id)
        rows = self.db.execute(
            select(User.nombres, User.apellidos, total)
            .select_from(Ticket)
            .outerjoin(User, Ticket.tecnico_asignado_id == User.id)
            .group_by(User.id, User.nombres, User.apellidos)
            .order_by(total.desc())
        ).all()
        result = []
        for first_name, last_name, count in rows:
            label = f"{first_name} {last_name}".strip() if first_name or last_name else "SIN ASIGNAR"
            result.append((label, int(count)))
        return result

    def count_by_month(
        self,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list[tuple[str, int]]:
        if self.db.get_bind().dialect.name == "postgresql":
            month = func.to_char(Ticket.fecha_creacion, "YYYY-MM")
        else:
            month = func.strftime("%Y-%m", Ticket.fecha_creacion)
        total = func.count(Ticket.id)
        rows = self.db.execute(
            select(month, total)
            .where(
                Ticket.fecha_creacion.is_not(None),
                *self._dashboard_scope_filters(creator_id, technician_id, client_id),
            )
            .group_by(month)
            .order_by(month.asc())
        ).all()
        return [(name, int(count)) for name, count in rows]

    def average_duration_minutes(
        self,
        field_name: str,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> tuple[float | None, int, int]:
        end_column = getattr(Ticket, field_name)
        base_filters = [
            Ticket.fecha_creacion.is_not(None),
            end_column.is_not(None),
            *self._dashboard_scope_filters(creator_id, technician_id, client_id),
        ]
        if field_name == "fecha_resolucion":
            base_filters.append(Ticket.estado.has(TicketStatus.nombre.in_(RESOLUTION_STATUSES)))
        inconsistent = self.db.scalar(
            select(func.count(Ticket.id)).where(*base_filters, end_column < Ticket.fecha_creacion)
        ) or 0

        if self.db.get_bind().dialect.name == "postgresql":
            duration_minutes = func.extract("epoch", end_column - Ticket.fecha_creacion) / 60.0
        else:
            duration_minutes = (func.julianday(end_column) - func.julianday(Ticket.fecha_creacion)) * 24.0 * 60.0

        avg_value, samples = self.db.execute(
            select(func.avg(duration_minutes), func.count(Ticket.id)).where(
                *base_filters,
                end_column >= Ticket.fecha_creacion,
            )
        ).one()
        if samples == 0 or avg_value is None:
            return None, 0, int(inconsistent)
        return round(float(avg_value), 2), int(samples), int(inconsistent)

    def list_recent_for_dashboard(
        self,
        limit: int = 5,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list[Ticket]:
        return list(
            self.db.scalars(
                select(Ticket)
                .options(*self._dashboard_ticket_options())
                .where(*self._dashboard_scope_filters(creator_id, technician_id, client_id))
                .order_by(Ticket.fecha_creacion.desc())
                .limit(limit)
            ).all()
        )

    def list_critical_for_dashboard(
        self,
        limit: int = 5,
        creator_id: int | None = None,
        technician_id: int | None = None,
        client_id: int | None = None,
    ) -> list[Ticket]:
        return list(
            self.db.scalars(
                select(Ticket)
                .options(*self._dashboard_ticket_options())
                .join(Priority, Ticket.prioridad_final_id == Priority.id)
                .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
                .where(Priority.nombre == "CRITICA", TicketStatus.nombre.in_(ACTIVE_STATUSES), *self._dashboard_scope_filters(creator_id, technician_id, client_id))
                .order_by(Ticket.fecha_creacion.desc())
                .limit(limit)
            ).all()
        )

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
