from pydantic import BaseModel

from app.schemas.ticket import TicketListItem


class MetricItem(BaseModel):
    nombre: str
    total: int


class AdminDashboard(BaseModel):
    totalTickets: int
    pendientes: int
    asignados: int
    enProceso: int
    resueltos: int
    cerrados: int
    criticos: int
    ticketsPorEstado: list[MetricItem]
    ticketsPorCategoria: list[MetricItem]
    ticketsPorPrioridad: list[MetricItem]
    ticketsPorCliente: list[MetricItem]
    ticketsPorSistema: list[MetricItem]
    ticketsPorTecnico: list[MetricItem]
    ticketsPorMes: list[MetricItem]
    tiempoPromedioClasificacion: float | None
    tiempoPromedioAsignacion: float | None
    tiempoPromedioPrimeraRespuesta: float | None
    tiempoPromedioResolucion: float | None


class TechnicianDashboard(BaseModel):
    ticketsAsignados: int
    pendientes: int
    enProceso: int
    resueltos: int
    criticos: int
    tiempoPromedioPrimeraRespuesta: float | None
    ticketsRecientes: list[TicketListItem]


class ClientDashboard(BaseModel):
    totalTickets: int
    pendientes: int
    asignados: int
    enProceso: int
    resueltos: int
    cerrados: int
    ticketsRecientes: list[TicketListItem]
