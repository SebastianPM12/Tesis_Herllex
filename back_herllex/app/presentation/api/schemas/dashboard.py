from pydantic import BaseModel, Field

from app.presentation.api.schemas.ticket import TicketListItem


class MetricItem(BaseModel):
    nombre: str
    total: int


class TimeMetric(BaseModel):
    promedioMinutos: float | None
    muestras: int
    descartadosInconsistentes: int = 0


class EvolutionItem(BaseModel):
    periodo: str
    creados: int
    resueltos: int


class TechnicianLoadItem(BaseModel):
    tecnicoId: int | None
    tecnico: str
    pendientes: int
    asignados: int
    enProceso: int
    altaOCritica: int
    resueltos: int
    totalActivos: int


class DashboardBase(BaseModel):
    totalTickets: int
    activos: int = 0
    pendientes: int
    asignados: int
    enProceso: int
    resueltos: int
    cerrados: int
    criticos: int
    altaOCritica: int = 0
    sinAsignar: int = 0
    tecnicosConCarga: int = 0
    clientesActivos: int = 0
    sistemasActivos: int = 0
    tecnicosActivos: int = 0
    ticketsPorEstado: list[MetricItem]
    ticketsPorCategoria: list[MetricItem]
    ticketsPorPrioridad: list[MetricItem]
    ticketsPorCliente: list[MetricItem] = Field(default_factory=list)
    ticketsPorSistema: list[MetricItem] = Field(default_factory=list)
    ticketsPorTecnico: list[MetricItem] = Field(default_factory=list)
    ticketsPorMes: list[MetricItem] = Field(default_factory=list)
    evolucion: list[EvolutionItem] = Field(default_factory=list)
    cargaTecnicos: list[TechnicianLoadItem] = Field(default_factory=list)
    ticketsAtencion: list[TicketListItem] = Field(default_factory=list)
    tiempoPromedioClasificacion: TimeMetric
    tiempoPromedioAsignacion: TimeMetric
    tiempoPromedioResolucion: TimeMetric
    ticketsRecientes: list[TicketListItem]
    ticketsCriticos: list[TicketListItem]
    mlCategoriaAccuracyPreparado: bool


class AdminDashboard(DashboardBase):
    pass


class TechnicianDashboard(DashboardBase):
    ticketsAsignados: int


class ClientDashboard(DashboardBase):
    pass


class SupervisorDashboard(DashboardBase):
    pass
