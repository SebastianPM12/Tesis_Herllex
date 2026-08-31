from sqlalchemy.orm import Session

from app.models.user import User
from app.repositories.ticket_repository import TicketRepository
from app.schemas.dashboard import MetricItem, TimeMetric
from app.services.ticket_service import serialize_ticket


STATUS_PENDING = "PENDIENTE"
STATUS_ASSIGNED = "ASIGNADO"
STATUS_IN_PROGRESS = "EN_PROCESO"
STATUS_RESOLVED = "RESUELTO"
STATUS_CLOSED = "CERRADO"


class DashboardService:
    def __init__(self, db: Session) -> None:
        self.tickets = TicketRepository(db)

    def admin_dashboard(self) -> dict:
        summary = self._summary()
        return {
            **summary,
            "ticketsPorCliente": self._metric_items(self.tickets.count_by_client()),
            "ticketsPorSistema": self._metric_items(self.tickets.count_by_system()),
            "ticketsPorTecnico": self._metric_items(self.tickets.count_by_technician()),
            "ticketsPorMes": self._metric_items(self.tickets.count_by_month()),
        }

    def technician_dashboard(self, current_user: User) -> dict:
        summary = self._summary(technician_id=current_user.id)
        return {
            **summary,
            "ticketsAsignados": summary["totalTickets"],
        }

    def client_dashboard(self, current_user: User) -> dict:
        return self._summary(creator_id=current_user.id)

    def _summary(self, creator_id: int | None = None, technician_id: int | None = None) -> dict:
        total = self.tickets.count_dashboard_tickets(creator_id=creator_id, technician_id=technician_id)
        status_items = self.tickets.count_by_status(creator_id=creator_id, technician_id=technician_id)
        status_counts = {name: count for name, count in status_items}
        return {
            "totalTickets": total,
            "pendientes": status_counts.get(STATUS_PENDING, 0),
            "asignados": status_counts.get(STATUS_ASSIGNED, 0),
            "enProceso": status_counts.get(STATUS_IN_PROGRESS, 0),
            "resueltos": status_counts.get(STATUS_RESOLVED, 0),
            "cerrados": status_counts.get(STATUS_CLOSED, 0),
            "criticos": self.tickets.count_critical_final_priority(creator_id=creator_id, technician_id=technician_id),
            "ticketsPorEstado": self._metric_items(status_items),
            "ticketsPorCategoria": self._metric_items(
                self.tickets.count_by_final_category(creator_id=creator_id, technician_id=technician_id)
            ),
            "ticketsPorPrioridad": self._metric_items(
                self.tickets.count_by_final_priority(creator_id=creator_id, technician_id=technician_id)
            ),
            "tiempoPromedioClasificacion": self._time_metric(
                "fecha_clasificacion",
                creator_id=creator_id,
                technician_id=technician_id,
            ),
            "tiempoPromedioAsignacion": self._time_metric(
                "fecha_asignacion",
                creator_id=creator_id,
                technician_id=technician_id,
            ),
            "tiempoPromedioPrimeraRespuesta": self._time_metric(
                "fecha_primera_respuesta",
                creator_id=creator_id,
                technician_id=technician_id,
            ),
            "tiempoPromedioResolucion": self._time_metric(
                "fecha_resolucion",
                creator_id=creator_id,
                technician_id=technician_id,
            ),
            "ticketsRecientes": [
                serialize_ticket(ticket)
                for ticket in self.tickets.list_recent_for_dashboard(
                    creator_id=creator_id,
                    technician_id=technician_id,
                )
            ],
            "ticketsCriticos": [
                serialize_ticket(ticket)
                for ticket in self.tickets.list_critical_for_dashboard(
                    creator_id=creator_id,
                    technician_id=technician_id,
                )
            ],
            "mlCategoriaAccuracyPreparado": True,
        }

    def _time_metric(self, field_name: str, creator_id: int | None = None, technician_id: int | None = None) -> TimeMetric:
        average, samples, inconsistent = self.tickets.average_duration_minutes(
            field_name,
            creator_id=creator_id,
            technician_id=technician_id,
        )
        return TimeMetric(
            promedioMinutos=average,
            muestras=samples,
            descartadosInconsistentes=inconsistent,
        )

    def _metric_items(self, rows: list[tuple[str, int]]) -> list[MetricItem]:
        return [MetricItem(nombre=name, total=total) for name, total in rows]