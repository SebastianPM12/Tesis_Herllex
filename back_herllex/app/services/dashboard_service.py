from collections import Counter
from datetime import datetime

from sqlalchemy.orm import Session

from app.models.ticket import Ticket
from app.models.user import User
from app.repositories.ticket_repository import TicketRepository
from app.schemas.dashboard import MetricItem
from app.services.ticket_service import serialize_ticket


class DashboardService:
    def __init__(self, db: Session) -> None:
        self.tickets = TicketRepository(db)

    def admin_dashboard(self) -> dict:
        tickets = self.tickets.list_for_dashboard()
        return {
            "totalTickets": len(tickets),
            "pendientes": self._count_status(tickets, "PENDIENTE"),
            "asignados": self._count_status(tickets, "ASIGNADO"),
            "enProceso": self._count_status(tickets, "EN_PROCESO"),
            "resueltos": self._count_status(tickets, "RESUELTO"),
            "cerrados": self._count_status(tickets, "CERRADO"),
            "criticos": sum(1 for ticket in tickets if self._is_critical(ticket)),
            "ticketsPorEstado": self._count_by([ticket.estado.nombre for ticket in tickets]),
            "ticketsPorCategoria": self._count_by(
                [
                    (ticket.categoria_final or ticket.categoria_predicha).nombre
                    if (ticket.categoria_final or ticket.categoria_predicha)
                    else None
                    for ticket in tickets
                ]
            ),
            "ticketsPorPrioridad": self._count_by(
                [
                    (ticket.prioridad_final or ticket.prioridad_sugerida).nombre
                    if (ticket.prioridad_final or ticket.prioridad_sugerida)
                    else None
                    for ticket in tickets
                ]
            ),
            "ticketsPorCliente": self._count_by([ticket.cliente.razon_social for ticket in tickets]),
            "ticketsPorSistema": self._count_by([ticket.sistema.nombre for ticket in tickets]),
            "ticketsPorTecnico": self._count_by(
                [f"{ticket.tecnico.nombres} {ticket.tecnico.apellidos}" if ticket.tecnico else None for ticket in tickets]
            ),
            "ticketsPorMes": self._count_by([ticket.fecha_creacion.strftime("%Y-%m") for ticket in tickets]),
            "tiempoPromedioClasificacion": self._average_hours(tickets, "fecha_clasificacion"),
            "tiempoPromedioAsignacion": self._average_hours(tickets, "fecha_asignacion"),
            "tiempoPromedioPrimeraRespuesta": self._average_hours(tickets, "fecha_primera_respuesta"),
            "tiempoPromedioResolucion": self._average_hours(tickets, "fecha_resolucion"),
        }

    def technician_dashboard(self, current_user: User) -> dict:
        tickets = self.tickets.list_by_technician(current_user.id)
        return {
            "ticketsAsignados": len(tickets),
            "pendientes": self._count_status(tickets, "PENDIENTE"),
            "enProceso": self._count_status(tickets, "EN_PROCESO"),
            "resueltos": self._count_status(tickets, "RESUELTO"),
            "criticos": sum(1 for ticket in tickets if self._is_critical(ticket)),
            "tiempoPromedioPrimeraRespuesta": self._average_hours(tickets, "fecha_primera_respuesta"),
            "ticketsRecientes": [serialize_ticket(ticket) for ticket in tickets[:5]],
        }

    def client_dashboard(self, current_user: User) -> dict:
        tickets = self.tickets.list_by_creator(current_user.id)
        return {
            "totalTickets": len(tickets),
            "pendientes": self._count_status(tickets, "PENDIENTE"),
            "asignados": self._count_status(tickets, "ASIGNADO"),
            "enProceso": self._count_status(tickets, "EN_PROCESO"),
            "resueltos": self._count_status(tickets, "RESUELTO"),
            "cerrados": self._count_status(tickets, "CERRADO"),
            "ticketsRecientes": [serialize_ticket(ticket) for ticket in tickets[:5]],
        }

    def _average_hours(self, tickets: list[Ticket], field_name: str) -> float | None:
        values = []
        for ticket in tickets:
            end_date: datetime | None = getattr(ticket, field_name)
            if end_date is not None:
                values.append((end_date - ticket.fecha_creacion).total_seconds() / 3600)
        if not values:
            return None
        return round(sum(values) / len(values), 2)

    def _count_by(self, values: list[str | None]) -> list[MetricItem]:
        counter = Counter(value or "Sin dato" for value in values)
        return [MetricItem(nombre=name, total=total) for name, total in counter.most_common()]

    def _count_status(self, tickets: list[Ticket], status_name: str) -> int:
        return sum(1 for ticket in tickets if ticket.estado.nombre == status_name)

    def _is_critical(self, ticket: Ticket) -> bool:
        priority = ticket.prioridad_final or ticket.prioridad_sugerida
        return priority is not None and priority.nombre == "CRITICA"
