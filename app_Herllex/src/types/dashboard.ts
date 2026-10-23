import type { TicketListItem } from "./ticket";

export interface DashboardMetricItem {
  nombre: string;
  total: number;
}

export interface DashboardTimeMetric {
  promedioMinutos: number | null;
  muestras: number;
  descartadosInconsistentes: number;
}

export interface DashboardEvolutionItem {
  periodo: string;
  creados: number;
  resueltos: number;
}

export interface TechnicianLoadItem {
  tecnicoId: number | null;
  tecnico: string;
  pendientes: number;
  asignados: number;
  enProceso: number;
  altaOCritica: number;
  resueltos: number;
  totalActivos: number;
}

export interface BackendDashboardResponse<TTicket = unknown> {
  totalTickets: number;
  activos?: number;
  ticketsAsignados?: number;
  pendientes: number;
  asignados: number;
  enProceso: number;
  resueltos: number;
  cerrados: number;
  criticos: number;
  altaOCritica?: number;
  sinAsignar?: number;
  tecnicosConCarga?: number;
  clientesActivos?: number;
  sistemasActivos?: number;
  tecnicosActivos?: number;
  ticketsPorEstado: DashboardMetricItem[];
  ticketsPorCategoria: DashboardMetricItem[];
  ticketsPorPrioridad: DashboardMetricItem[];
  ticketsPorCliente?: DashboardMetricItem[];
  ticketsPorSistema?: DashboardMetricItem[];
  ticketsPorTecnico?: DashboardMetricItem[];
  ticketsPorMes?: DashboardMetricItem[];
  evolucion?: DashboardEvolutionItem[];
  cargaTecnicos?: TechnicianLoadItem[];
  ticketsAtencion?: TTicket[];
  tiempoPromedioClasificacion: DashboardTimeMetric;
  tiempoPromedioAsignacion: DashboardTimeMetric;
  tiempoPromedioResolucion: DashboardTimeMetric;
  ticketsRecientes: TTicket[];
  ticketsCriticos: TTicket[];
  mlCategoriaAccuracyPreparado: boolean;
}

export interface DashboardStats {
  total: number;
  totalTickets: number;
  activos: number;
  ticketsAsignados: number;
  pendientes: number;
  asignados: number;
  enProceso: number;
  resueltos: number;
  cerrados: number;
  criticos: number;
  altaOCritica: number;
  sinAsignar: number;
  tecnicosConCarga: number;
  clientesActivos: number;
  sistemasActivos: number;
  tecnicosActivos: number;
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  byPriority: Record<string, number>;
  byClient: Record<string, number>;
  bySystem: Record<string, number>;
  byTechnician: Record<string, number>;
  byMonth: Record<string, number>;
  evolution: DashboardEvolutionItem[];
  technicianLoad: TechnicianLoadItem[];
  tiempoPromedioClasificacion: DashboardTimeMetric;
  tiempoPromedioAsignacion: DashboardTimeMetric;
  tiempoPromedioResolucion: DashboardTimeMetric;
  clasificacionPromedio: string;
  asignacionPromedio: string;
  resolucionPromedio: string;
  ticketsRecientes: TicketListItem[];
  ticketsCriticos: TicketListItem[];
  ticketsAtencion: TicketListItem[];
  mlCategoriaAccuracyPreparado: boolean;
}
