from pydantic import BaseModel, Field

from app.presentation.api.schemas.dashboard import MetricItem, TimeMetric
from app.presentation.api.schemas.ticket import TicketListItem


class EvolutionItem(BaseModel):
    periodo: str
    creados: int
    resueltos: int


class ResolutionRatio(BaseModel):
    porcentaje: float | None
    resueltos: int
    total: int


class ReportSummary(BaseModel):
    ticketsCreados: int
    ticketsActivos: int
    ticketsResueltos: int
    ticketsCerrados: int
    tiempoPromedioResolucion: TimeMetric
    ratioResolucion: ResolutionRatio


class ReportResponse(BaseModel):
    resumen: ReportSummary
    ticketsPorEstado: list[MetricItem]
    ticketsPorPrioridad: list[MetricItem]
    ticketsPorCategoria: list[MetricItem]
    ticketsPorSistema: list[MetricItem]
    ticketsPorCliente: list[MetricItem] = Field(default_factory=list)
    ticketsPorTecnico: list[MetricItem] = Field(default_factory=list)
    evolucion: list[EvolutionItem]
    items: list[TicketListItem]
    total: int
    page: int
    page_size: int
    pages: int
