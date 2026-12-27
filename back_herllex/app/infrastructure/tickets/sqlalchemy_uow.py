from datetime import datetime
from sqlalchemy import select

from sqlalchemy.orm import Session

from app.infrastructure.time import utc_now
from app.domain.tickets.entities import MlReviewSnapshot, TicketDecisionSnapshot, TicketSnapshot
from app.domain.exceptions import DomainValidationError
from app.domain.tickets.enums import MlReviewResult, TicketStatusName
from app.domain.users.roles import RoleName
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_decision import TicketDecision
from app.infrastructure.database.models.ticket_ml_prediction import TicketMlPrediction
from app.infrastructure.database.models.ticket_ml_review import TicketMlReview
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.repositories.catalog_repository import CatalogRepository
from app.infrastructure.database.repositories.client_system_repository import ClientSystemRepository
from app.infrastructure.database.repositories.ticket_repository import TicketRepository
from app.infrastructure.database.repositories.user_repository import UserRepository


class SqlAlchemyTicketUnitOfWork:
    """SQLAlchemy adapter. Transaction ownership stays at the use-case boundary."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.tickets = TicketRepository(db)
        self.client_systems = ClientSystemRepository(db)
        self.users = UserRepository(db)
        self.catalogs = CatalogRepository(db)

    def _row(self, ticket_id: int) -> Ticket | None:
        return self.tickets.get_by_id(ticket_id)

    def _snapshot(self, ticket: Ticket) -> TicketSnapshot:
        return TicketSnapshot(
            id=ticket.id,
            codigo=ticket.codigo,
            creator_id=ticket.usuario_creador_id,
            client_id=ticket.cliente_id,
            system_id=ticket.sistema_id,
            assigned_technician_id=ticket.tecnico_asignado_id,
            status=TicketStatusName(ticket.estado.nombre),
            solution=ticket.solucion,
            creator_is_client=ticket.usuario_creador.rol.nombre.upper() == RoleName.CLIENTE.value,
            resolved_at=ticket.fecha_resolucion,
            closed_at=ticket.fecha_cierre,
            final_category_id=ticket.categoria_final_id,
            final_priority_id=ticket.prioridad_final_id,
            is_historical=ticket.es_historico,
        )

    def get_ticket(self, ticket_id: int) -> TicketSnapshot | None:
        return self.get_ticket_for_update(ticket_id)

    def get_ticket_for_update(self, ticket_id: int) -> TicketSnapshot | None:
        ticket = self.db.scalar(select(Ticket).where(Ticket.id == ticket_id).with_for_update())
        if ticket is not None and ticket.es_historico:
            raise DomainValidationError("Los tickets del pretest son de solo lectura.")
        return self._snapshot(ticket) if ticket else None

    def resolved_ticket_ids(self) -> list[int]:
        return list(self.db.scalars(
            select(Ticket.id).join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(TicketStatus.nombre == TicketStatusName.RESUELTO.value, Ticket.es_historico.is_(False))
        ).all())

    def latest_decision(self, ticket_id: int) -> TicketDecisionSnapshot | None:
        row = self.db.scalar(
            select(TicketDecision).where(TicketDecision.ticket_id == ticket_id)
            .order_by(TicketDecision.fecha.desc(), TicketDecision.id.desc()).limit(1)
        )
        return TicketDecisionSnapshot(row.usuario_id, row.decision, row.motivo, row.fecha) if row else None

    def has_ml_prediction(self, ticket_id: int) -> bool:
        return self.db.scalar(select(TicketMlPrediction.id).where(TicketMlPrediction.ticket_id == ticket_id)) is not None

    def list_ml_reviews(self, ticket_id: int) -> list[MlReviewSnapshot]:
        rows = self.db.scalars(
            select(TicketMlReview).where(TicketMlReview.ticket_id == ticket_id)
            .order_by(TicketMlReview.fecha.asc(), TicketMlReview.id.asc())
        ).all()
        return [
            MlReviewSnapshot(
                id=row.id, ticket_id=row.ticket_id, supervisor_id=row.supervisor_id,
                supervisor_name=row.supervisor_nombre, result=MlReviewResult(row.resultado),
                category_before_id=row.categoria_anterior_id, category_before_name=row.categoria_anterior_nombre,
                category_after_id=row.categoria_final_id, category_after_name=row.categoria_final_nombre,
                priority_before_id=row.prioridad_anterior_id, priority_before_name=row.prioridad_anterior_nombre,
                priority_after_id=row.prioridad_final_id, priority_after_name=row.prioridad_final_nombre,
                technician_before_id=row.tecnico_anterior_id, technician_before_name=row.tecnico_anterior_nombre,
                technician_after_id=row.tecnico_final_id, technician_after_name=row.tecnico_final_nombre,
                reviewed_at=row.fecha,
            ) for row in rows
        ]

    def add_ml_review(
        self, *, ticket_id: int, supervisor_id: int, result: MlReviewResult,
        category_before_id: int | None, category_after_id: int,
        priority_before_id: int | None, priority_after_id: int,
        technician_before_id: int | None, technician_after_id: int,
        reviewed_at: datetime,
    ) -> None:
        def name(model, row_id: int | None) -> str | None:
            if row_id is None:
                return None
            row = self.db.get(model, row_id)
            if row is None:
                raise RuntimeError("No se pudo guardar el snapshot de la revision ML.")
            return f"{row.nombres} {row.apellidos}".strip() if model is User else row.nombre

        self.db.add(TicketMlReview(
            ticket_id=ticket_id, supervisor_id=supervisor_id,
            supervisor_nombre=name(User, supervisor_id), resultado=result.value,
            categoria_anterior_id=category_before_id, categoria_anterior_nombre=name(Category, category_before_id),
            categoria_final_id=category_after_id, categoria_final_nombre=name(Category, category_after_id),
            prioridad_anterior_id=priority_before_id, prioridad_anterior_nombre=name(Priority, priority_before_id),
            prioridad_final_id=priority_after_id, prioridad_final_nombre=name(Priority, priority_after_id),
            tecnico_anterior_id=technician_before_id, tecnico_anterior_nombre=name(User, technician_before_id),
            tecnico_final_id=technician_after_id, tecnico_final_nombre=name(User, technician_after_id),
            fecha=reviewed_at,
        ))
        self.db.flush()

    def add_decision(self, ticket_id: int, user_id: int | None, decision: str, reason: str | None, decided_at: datetime) -> None:
        self.db.add(TicketDecision(ticket_id=ticket_id, usuario_id=user_id, decision=decision, motivo=reason, fecha=decided_at))
        self.db.flush()

    def client_has_active_system(self, client_id: int, system_id: int) -> bool:
        return self.client_systems.client_has_active_system(client_id, system_id)

    def client_is_active(self, client_id: int) -> bool:
        client = self.db.get(Client, client_id)
        return bool(client and client.activo)

    def is_active_technician(self, user_id: int) -> bool:
        user = self.users.get_by_id(user_id)
        return bool(user and user.activo and user.rol.nombre.upper() == RoleName.TECNICO.value)

    def category_is_active(self, category_id: int) -> bool:
        category = self.catalogs.categories.get_by_id(category_id)
        return bool(category and category.activo)

    def priority_exists(self, priority_id: int) -> bool:
        return self.catalogs.priorities.get_by_id(priority_id) is not None

    def status_name_for_id(self, status_id: int) -> str | None:
        status = self.catalogs.statuses.get_by_id(status_id)
        return status.nombre if status else None

    def _generate_ticket_code(self) -> str:
        year = utc_now().year
        self.tickets.lock_code_sequence(year)
        last_code = self.tickets.get_last_code_for_year(year)
        next_number = 1
        if last_code:
            try:
                next_number = int(last_code.split("-")[-1]) + 1
            except ValueError:
                next_number = 1
        return f"INC-{year}-{next_number:04d}"

    def create_pending_ticket(
        self,
        *,
        client_id: int,
        creator_id: int,
        system_id: int,
        title: str,
        description: str,
    ) -> TicketSnapshot:
        pending = self.catalogs.get_status_by_name(TicketStatusName.PENDIENTE.value)
        if pending is None:
            raise RuntimeError("Estado PENDIENTE no configurado.")
        now = utc_now()
        ticket = Ticket(
            codigo=self._generate_ticket_code(),
            cliente_id=client_id,
            usuario_creador_id=creator_id,
            sistema_id=system_id,
            titulo=title,
            descripcion=description,
            estado=pending,
            tecnico_sugerido_id=None,
            fecha_creacion=now,
            fecha_actualizacion=now,
        )
        self.tickets.add(ticket)
        return self._snapshot(ticket)

    def assign_technician(
        self,
        ticket_id: int,
        technician_id: int,
        assigned_at: datetime,
    ) -> tuple[str | None, str]:
        ticket = self._row(ticket_id)
        technician = self.users.get_by_id(technician_id)
        if ticket is None or technician is None:
            raise RuntimeError("Ticket o tecnico no disponible.")
        old_name = (
            f"{ticket.tecnico.nombres} {ticket.tecnico.apellidos}".strip()
            if ticket.tecnico
            else None
        )
        new_name = f"{technician.nombres} {technician.apellidos}".strip()
        ticket.tecnico_asignado_id = technician_id
        ticket.fecha_asignacion = assigned_at
        ticket.fecha_actualizacion = assigned_at
        self.db.flush()
        return old_name, new_name

    def change_category(
        self,
        ticket_id: int,
        category_id: int,
        changed_at: datetime,
    ) -> tuple[str | None, str]:
        ticket = self._row(ticket_id)
        category = self.catalogs.categories.get_by_id(category_id)
        if ticket is None or category is None:
            raise RuntimeError("Ticket o categoria no disponible.")
        old_name = ticket.categoria_final.nombre if ticket.categoria_final else None
        ticket.categoria_final_id = category_id
        ticket.fecha_clasificacion = changed_at
        ticket.fecha_actualizacion = changed_at
        self.db.flush()
        return old_name, category.nombre

    def change_priority(
        self,
        ticket_id: int,
        priority_id: int,
        changed_at: datetime,
    ) -> tuple[str | None, str]:
        ticket = self._row(ticket_id)
        priority = self.catalogs.priorities.get_by_id(priority_id)
        if ticket is None or priority is None:
            raise RuntimeError("Ticket o prioridad no disponible.")
        old_name = ticket.prioridad_final.nombre if ticket.prioridad_final else None
        ticket.prioridad_final_id = priority_id
        ticket.fecha_actualizacion = changed_at
        self.db.flush()
        return old_name, priority.nombre

    def change_status(
        self,
        ticket_id: int,
        status: str,
        changed_at: datetime,
        solution: str | None = None,
    ) -> None:
        ticket = self._row(ticket_id)
        status_row = self.catalogs.get_status_by_name(status)
        if ticket is None or status_row is None:
            raise RuntimeError("Ticket o estado no disponible.")
        ticket.estado_id = status_row.id
        ticket.fecha_actualizacion = changed_at
        if solution is not None:
            ticket.solucion = solution
        if status == TicketStatusName.RESUELTO.value:
            ticket.fecha_resolucion = changed_at
            ticket.fecha_cierre = None
        elif status == TicketStatusName.CERRADO.value:
            ticket.fecha_cierre = changed_at
        else:
            ticket.fecha_resolucion = None
            ticket.fecha_cierre = None
        self.db.flush()

    def add_history(
        self,
        ticket_id: int,
        actor_id: int | None,
        event: str,
        description: str,
        old_value: str | None = None,
        new_value: str | None = None,
    ) -> None:
        self.db.add(
            TicketHistory(
                ticket_id=ticket_id,
                usuario_id=actor_id,
                tipo_evento=event,
                descripcion=description,
                valor_anterior=old_value,
                valor_nuevo=new_value,
            )
        )
        self.db.flush()

    def add_notification(
        self,
        user_id: int,
        event: str,
        title: str,
        message: str,
        ticket_id: int | None,
    ) -> None:
        self.db.add(
            Notification(
                usuario_id=user_id,
                tipo=event,
                titulo=title,
                mensaje=message,
                ticket_id=ticket_id,
            )
        )
        self.db.flush()

    def active_admin_ids(self) -> list[int]:
        return [
            user.id
            for user in self.users.list_users(rol=RoleName.ADMINISTRADOR.value, activo=True)
        ]

    def active_client_user_ids(self, client_id: int) -> list[int]:
        return list(self.db.scalars(
            select(User.id).join(Role, User.rol_id == Role.id)
            .where(User.cliente_id == client_id, User.activo.is_(True), Role.nombre == RoleName.CLIENTE.value)
        ).all())

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()
