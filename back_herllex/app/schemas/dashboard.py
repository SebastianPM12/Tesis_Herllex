from pydantic import BaseModel

from app.schemas.ticket import TicketListItem


class MetricItem(BaseModel):
    nombre: str
    total: int


class TimeMetric(BaseModel):
    promedioMinutos: float | None
    muestras: int
    descartadosInconsistentes: int = 0


class DashboardBase(BaseModel):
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
    tiempoPromedioClasificacion: TimeMetric
    tiempoPromedioAsignacion: TimeMetric
    tiempoPromedioPrimeraRespuesta: TimeMetric
    tiempoPromedioResolucion: TimeMetric
    ticketsRecientes: list[TicketListItem]
    ticketsCriticos: list[TicketListItem]
    mlCategoriaAccuracyPreparado: bool


class AdminDashboard(DashboardBase):
    ticketsPorCliente: list[MetricItem]
    ticketsPorSistema: list[MetricItem]
    ticketsPorTecnico: list[MetricItem]
    ticketsPorMes: list[MetricItem]


class TechnicianDashboard(DashboardBase):
    ticketsAsignados: int


class ClientDashboard(DashboardBase):
    pass