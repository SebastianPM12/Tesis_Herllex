from datetime import datetime, time, timedelta
import math

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.application.analytics.definitions import ACTIVE_STATUSES, CLOSED_STATUS, HIGH_PRIORITIES, RESOLVED_STATUS, RESOLUTION_STATUSES, TECHNICIAN_WORKLOAD_STATUSES
from app.application.ports.analytics_query import AnalyticsScope, ReportFilters
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User
from app.infrastructure.database.repositories.ticket_repository import TicketRepository
from app.infrastructure.services.ticket_service import serialize_ticket


class SqlAlchemyAnalyticsQuery:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.tickets = TicketRepository(db)

    @staticmethod
    def _metric_items(rows) -> list[dict]:
        return [{"nombre": name, "total": int(total)} for name, total in rows]

    @staticmethod
    def _scope_conditions(scope: AnalyticsScope) -> list:
        conditions = []
        if scope.creator_id is not None:
            conditions.append(Ticket.usuario_creador_id == scope.creator_id)
        if scope.client_id is not None:
            conditions.append(Ticket.cliente_id == scope.client_id)
        if scope.technician_id is not None:
            conditions.append(Ticket.tecnico_asignado_id == scope.technician_id)
        return conditions

    def _month_expression(self, column):
        if self.db.get_bind().dialect.name == "postgresql":
            return func.to_char(column, "YYYY-MM")
        return func.strftime("%Y-%m", column)

    def _evolution(self, conditions: list) -> list[dict]:
        created_month = self._month_expression(Ticket.fecha_creacion)
        resolved_month = self._month_expression(Ticket.fecha_resolucion)
        created_rows = self.db.execute(
            select(created_month, func.count(Ticket.id))
            .where(*conditions, Ticket.fecha_creacion.is_not(None))
            .group_by(created_month)
        ).all()
        resolved_rows = self.db.execute(
            select(resolved_month, func.count(Ticket.id))
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(*conditions, TicketStatus.nombre.in_(RESOLUTION_STATUSES), Ticket.fecha_resolucion.is_not(None), Ticket.fecha_resolucion >= Ticket.fecha_creacion)
            .group_by(resolved_month)
        ).all()
        periods: dict[str, dict] = {}
        for period, total in created_rows:
            periods.setdefault(period, {"periodo": period, "creados": 0, "resueltos": 0})["creados"] = int(total)
        for period, total in resolved_rows:
            periods.setdefault(period, {"periodo": period, "creados": 0, "resueltos": 0})["resueltos"] = int(total)
        return [periods[key] for key in sorted(periods)]

    def _workload(self, scope: AnalyticsScope) -> list[dict]:
        rows = self.db.execute(
            select(User.id, User.nombres, User.apellidos, TicketStatus.nombre, Priority.nombre, func.count(Ticket.id))
            .select_from(Ticket)
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .outerjoin(User, Ticket.tecnico_asignado_id == User.id)
            .outerjoin(Priority, Ticket.prioridad_final_id == Priority.id)
            .where(TicketStatus.nombre.in_(TECHNICIAN_WORKLOAD_STATUSES), Ticket.tecnico_asignado_id.is_not(None), Ticket.es_historico.is_(False), *self._scope_conditions(scope))
            .group_by(User.id, User.nombres, User.apellidos, TicketStatus.nombre, Priority.nombre)
        ).all()
        result: dict[int | None, dict] = {}
        for user_id, first_name, last_name, status_name, priority_name, total in rows:
            item = result.setdefault(
                user_id,
                {
                    "tecnicoId": user_id,
                    "tecnico": f"{first_name or ''} {last_name or ''}".strip() or "Sin asignar",
                    "pendientes": 0,
                    "asignados": 0,
                    "enProceso": 0,
                    "altaOCritica": 0,
                    "resueltos": 0,
                    "totalActivos": 0,
                },
            )
            key = {"ASIGNADO": "asignados", "EN_PROCESO": "enProceso"}[status_name]
            item[key] += int(total)
            item["totalActivos"] += int(total)
            if priority_name in HIGH_PRIORITIES:
                item["altaOCritica"] += int(total)
        active_items = [item for item in result.values() if item["totalActivos"] > 0]
        return sorted(active_items, key=lambda item: (-item["totalActivos"], item["tecnico"]))

    def _attention_tickets(self, scope: AnalyticsScope, limit: int = 8) -> list[dict]:
        rows = self.db.scalars(
            select(Ticket)
            .options(*self.tickets._dashboard_ticket_options())
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .outerjoin(Priority, Ticket.prioridad_final_id == Priority.id)
            .where(
                TicketStatus.nombre.in_(ACTIVE_STATUSES),
                Ticket.es_historico.is_(False),
                or_(Ticket.tecnico_asignado_id.is_(None), Priority.nombre.in_(HIGH_PRIORITIES)),
                *self._scope_conditions(scope),
            )
            .order_by(Priority.nivel.desc().nullslast(), Ticket.fecha_creacion.asc())
            .limit(limit)
        ).all()
        return [serialize_ticket(ticket) for ticket in rows]

    def dashboard(self, scope: AnalyticsScope, role: str) -> dict:
        creator_id = scope.creator_id
        technician_id = scope.technician_id
        client_id = scope.client_id
        status_rows = self.tickets.count_by_status(creator_id=creator_id, technician_id=technician_id, client_id=client_id)
        status_counts = dict(status_rows)
        priority_rows = self.tickets.count_by_final_priority(creator_id=creator_id, technician_id=technician_id, client_id=client_id)
        active_priority_counts = dict(self.tickets.count_by_final_priority(creator_id=creator_id, technician_id=technician_id, client_id=client_id, statuses=ACTIVE_STATUSES))
        total = self.tickets.count_dashboard_tickets(creator_id=creator_id, technician_id=technician_id, client_id=client_id)
        conditions = [*self._scope_conditions(scope), Ticket.es_historico.is_(False)]
        classification = self.tickets.average_duration_minutes("fecha_clasificacion", creator_id, technician_id, client_id)
        assignment = self.tickets.average_duration_minutes("fecha_asignacion", creator_id, technician_id, client_id)
        resolution = self.tickets.average_duration_minutes("fecha_resolucion", creator_id, technician_id, client_id)
        active_count = sum(status_counts.get(status, 0) for status in ACTIVE_STATUSES)
        high_count = sum(active_priority_counts.get(priority, 0) for priority in HIGH_PRIORITIES)
        unassigned = self.db.scalar(
            select(func.count(Ticket.id))
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(TicketStatus.nombre.in_(ACTIVE_STATUSES), Ticket.tecnico_asignado_id.is_(None), *conditions)
        ) or 0
        active_technicians_with_load = self.db.scalar(
            select(func.count(func.distinct(Ticket.tecnico_asignado_id)))
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(TicketStatus.nombre.in_(ACTIVE_STATUSES), Ticket.tecnico_asignado_id.is_not(None), *conditions)
        ) or 0
        workload = self._workload(scope) if role in {"ADMINISTRADOR", "SUPERVISOR_TECNICO"} else []

        return {
            "totalTickets": total,
            "ticketsAsignados": total if technician_id is not None else 0,
            "activos": active_count,
            "pendientes": status_counts.get("PENDIENTE", 0),
            "asignados": status_counts.get("ASIGNADO", 0),
            "enProceso": status_counts.get("EN_PROCESO", 0),
            "resueltos": status_counts.get(RESOLVED_STATUS, 0),
            "cerrados": status_counts.get(CLOSED_STATUS, 0),
            "criticos": active_priority_counts.get("CRITICA", 0),
            "altaOCritica": high_count,
            "sinAsignar": int(unassigned),
            "tecnicosConCarga": int(active_technicians_with_load),
            "clientesActivos": self.db.scalar(select(func.count(Client.id)).where(Client.activo.is_(True))) or 0,
            "sistemasActivos": self.db.scalar(select(func.count(System.id)).where(System.activo.is_(True))) or 0,
            "tecnicosActivos": self.db.scalar(
                select(func.count(User.id)).join(Role, User.rol_id == Role.id).where(User.activo.is_(True), Role.nombre == "TECNICO")
            ) or 0,
            "ticketsPorEstado": self._metric_items(status_rows),
            "ticketsPorCategoria": self._metric_items(self.tickets.count_by_final_category(creator_id, technician_id, client_id)),
            "ticketsPorPrioridad": self._metric_items(priority_rows),
            "ticketsPorCliente": self._metric_items(self.tickets.count_by_client()) if role == "ADMINISTRADOR" else [],
            "ticketsPorSistema": self._metric_items(self.tickets.count_by_system(creator_id, technician_id, client_id)),
            "ticketsPorTecnico": [
                {"nombre": item["tecnico"], "total": item["totalActivos"]}
                for item in workload
            ],
            "ticketsPorMes": self._metric_items(self.tickets.count_by_month(creator_id, technician_id, client_id)),
            "evolucion": self._evolution(conditions),
            "cargaTecnicos": workload,
            "ticketsAtencion": self._attention_tickets(scope),
            "tiempoPromedioClasificacion": self._time_metric(classification),
            "tiempoPromedioAsignacion": self._time_metric(assignment),
            "tiempoPromedioResolucion": self._time_metric(resolution),
            "ticketsRecientes": [serialize_ticket(ticket) for ticket in self.tickets.list_recent_for_dashboard(5, creator_id, technician_id, client_id)],
            "ticketsCriticos": [serialize_ticket(ticket) for ticket in self.tickets.list_critical_for_dashboard(5, creator_id, technician_id, client_id)],
            "mlCategoriaAccuracyPreparado": False,
        }

    @staticmethod
    def _time_metric(values: tuple[float | None, int, int]) -> dict:
        average, samples, discarded = values
        return {"promedioMinutos": average, "muestras": samples, "descartadosInconsistentes": discarded}

    def _report_conditions(self, scope: AnalyticsScope, filters: ReportFilters, *, include_status: bool = True) -> list:
        conditions = self._scope_conditions(scope)
        if filters.date_from:
            conditions.append(Ticket.fecha_creacion >= datetime.combine(filters.date_from, time.min))
        if filters.date_to:
            conditions.append(Ticket.fecha_creacion < datetime.combine(filters.date_to + timedelta(days=1), time.min))
        if include_status and filters.status_id is not None:
            conditions.append(Ticket.estado_id == filters.status_id)
        if filters.priority_id is not None:
            conditions.append(Ticket.prioridad_final_id == filters.priority_id)
        if filters.category_id is not None:
            conditions.append(Ticket.categoria_final_id == filters.category_id)
        if filters.system_id is not None:
            conditions.append(Ticket.sistema_id == filters.system_id)
        if filters.client_id is not None:
            conditions.append(Ticket.cliente_id == filters.client_id)
        if filters.technician_id is not None:
            conditions.append(Ticket.tecnico_asignado_id == filters.technician_id)
        return conditions

    def _distribution(self, conditions: list, model, foreign_key, label_column, missing: str) -> list[dict]:
        label = func.coalesce(label_column, missing)
        rows = self.db.execute(
            select(label, func.count(Ticket.id))
            .select_from(Ticket)
            .outerjoin(model, foreign_key == model.id)
            .where(*conditions)
            .group_by(label)
            .order_by(func.count(Ticket.id).desc(), label.asc())
        ).all()
        return self._metric_items(rows)

    def _resolution_metric(self, conditions: list) -> dict:
        valid = [Ticket.fecha_creacion.is_not(None), Ticket.fecha_resolucion.is_not(None), Ticket.estado.has(TicketStatus.nombre.in_(RESOLUTION_STATUSES)), *conditions]
        inconsistent = self.db.scalar(select(func.count(Ticket.id)).where(*valid, Ticket.fecha_resolucion < Ticket.fecha_creacion)) or 0
        if self.db.get_bind().dialect.name == "postgresql":
            duration = func.extract("epoch", Ticket.fecha_resolucion - Ticket.fecha_creacion) / 60.0
        else:
            duration = (func.julianday(Ticket.fecha_resolucion) - func.julianday(Ticket.fecha_creacion)) * 1440.0
        average, samples = self.db.execute(
            select(func.avg(duration), func.count(Ticket.id)).where(*valid, Ticket.fecha_resolucion >= Ticket.fecha_creacion)
        ).one()
        return self._time_metric((round(float(average), 2) if average is not None else None, int(samples), int(inconsistent)))

    def _resolution_ratio(self, conditions: list) -> dict:
        total = int(self.db.scalar(select(func.count(Ticket.id)).where(*conditions)) or 0)
        resolved = int(self.db.scalar(
            select(func.count(Ticket.id)).where(
                *conditions,
                Ticket.estado.has(TicketStatus.nombre.in_(RESOLUTION_STATUSES)),
            )
        ) or 0)
        return {
            "porcentaje": round(resolved * 100 / total, 2) if total else None,
            "resueltos": resolved,
            "total": total,
        }

    def report(self, scope: AnalyticsScope, role: str, filters: ReportFilters) -> dict:
        conditions = self._report_conditions(scope, filters)
        indicator_conditions = self._report_conditions(scope, filters, include_status=False)
        total = self.db.scalar(select(func.count(Ticket.id)).where(*conditions)) or 0
        status_rows = self.db.execute(
            select(TicketStatus.nombre, func.count(Ticket.id))
            .select_from(Ticket)
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(*conditions)
            .group_by(TicketStatus.nombre)
            .order_by(func.count(Ticket.id).desc())
        ).all()
        status_counts = {name: int(count) for name, count in status_rows}
        sort_columns = {
            "fecha_creacion": Ticket.fecha_creacion,
            "fecha_resolucion": Ticket.fecha_resolucion,
            "codigo": Ticket.codigo,
        }
        sort_column = sort_columns.get(filters.sort_by, Ticket.fecha_creacion)
        ordering = sort_column.asc() if filters.sort_direction == "asc" else sort_column.desc()
        rows = self.db.scalars(
            select(Ticket)
            .options(*self.tickets._dashboard_ticket_options())
            .where(*conditions)
            .order_by(ordering, Ticket.id.desc())
            .offset((filters.page - 1) * filters.page_size)
            .limit(filters.page_size)
        ).all()
        by_client = self._distribution(conditions, Client, Ticket.cliente_id, Client.razon_social, "SIN CLIENTE") if role == "ADMINISTRADOR" else []
        technician_name = func.trim(func.coalesce(User.nombres, "") + " " + func.coalesce(User.apellidos, ""))
        by_technician = self._distribution(conditions, User, Ticket.tecnico_asignado_id, technician_name, "SIN ASIGNAR") if role in {"ADMINISTRADOR", "SUPERVISOR_TECNICO"} else []
        return {
            "resumen": {
                "ticketsCreados": int(total),
                "ticketsActivos": sum(status_counts.get(name, 0) for name in ACTIVE_STATUSES),
                "ticketsResueltos": status_counts.get(RESOLVED_STATUS, 0),
                "ticketsCerrados": status_counts.get(CLOSED_STATUS, 0),
                "tiempoPromedioResolucion": self._resolution_metric(indicator_conditions),
                "ratioResolucion": self._resolution_ratio(indicator_conditions),
            },
            "ticketsPorEstado": self._metric_items(status_rows),
            "ticketsPorPrioridad": self._distribution(conditions, Priority, Ticket.prioridad_final_id, Priority.nombre, "SIN DEFINIR"),
            "ticketsPorCategoria": self._distribution(conditions, Category, Ticket.categoria_final_id, Category.nombre, "SIN CLASIFICAR"),
            "ticketsPorSistema": self._distribution(conditions, System, Ticket.sistema_id, System.nombre, "SIN SISTEMA"),
            "ticketsPorCliente": by_client,
            "ticketsPorTecnico": by_technician,
            "evolucion": self._evolution(conditions),
            "items": [serialize_ticket(ticket) for ticket in rows],
            "total": int(total),
            "page": filters.page,
            "page_size": filters.page_size,
            "pages": math.ceil(total / filters.page_size) if total else 0,
        }
