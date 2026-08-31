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

export interface BackendDashboardResponse<TTicket = unknown> {
  totalTickets: number;
  ticketsAsignados?: number;
  pendientes: number;
  asignados: number;
  enProceso: number;
  resueltos: number;
  cerrados: number;
  criticos: number;
  ticketsPorEstado: DashboardMetricItem[];
  ticketsPorCategoria: DashboardMetricItem[];
  ticketsPorPrioridad: DashboardMetricItem[];
  ticketsPorCliente?: DashboardMetricItem[];
  ticketsPorSistema?: DashboardMetricItem[];
  ticketsPorTecnico?: DashboardMetricItem[];
  ticketsPorMes?: DashboardMetricItem[];
  tiempoPromedioClasificacion: DashboardTimeMetric;
  tiempoPromedioAsignacion: DashboardTimeMetric;
  tiempoPromedioPrimeraRespuesta: DashboardTimeMetric;
  tiempoPromedioResolucion: DashboardTimeMetric;
  ticketsRecientes: TTicket[];
  ticketsCriticos: TTicket[];
  mlCategoriaAccuracyPreparado: boolean;
}

export interface DashboardStats {
  total: number;
  totalTickets: number;
  ticketsAsignados: number;
  pendientes: number;
  asignados: number;
  enProceso: number;
  resueltos: number;
  cerrados: number;
  criticos: number;
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  byPriority: Record<string, number>;
  byClient: Record<string, number>;
  bySystem: Record<string, number>;
  byTechnician: Record<string, number>;
  byMonth: Record<string, number>;
  tiempoPromedioClasificacion: DashboardTimeMetric;
  tiempoPromedioAsignacion: DashboardTimeMetric;
  tiempoPromedioPrimeraRespuesta: DashboardTimeMetric;
  tiempoPromedioResolucion: DashboardTimeMetric;
  clasificacionPromedio: string;
  asignacionPromedio: string;
  primeraRespuestaPromedio: string;
  resolucionPromedio: string;
  ticketsRecientes: TicketListItem[];
  ticketsCriticos: TicketListItem[];
  mlCategoriaAccuracyPreparado: boolean;
}