import type { DashboardMetricItem, DashboardTimeMetric } from "./dashboard";
import type { TicketListItem } from "./ticket";

export interface ReportFilters {
  dateFrom?: string;
  dateTo?: string;
  statusId?: string;
  priorityId?: string;
  categoryId?: string;
  systemId?: string;
  clientId?: string;
  technicianId?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "fecha_creacion" | "fecha_resolucion" | "codigo";
  sortDirection?: "asc" | "desc";
}

export interface ReportSummary {
  created: number;
  active: number;
  resolved: number;
  closed: number;
  averageResolution: DashboardTimeMetric;
  resolutionRatio: {
    percentage: number | null;
    resolved: number;
    total: number;
  };
}

export interface ReportEvolutionItem {
  period: string;
  created: number;
  resolved: number;
}

export interface OperationalReport {
  summary: ReportSummary;
  byStatus: DashboardMetricItem[];
  byPriority: DashboardMetricItem[];
  byCategory: DashboardMetricItem[];
  bySystem: DashboardMetricItem[];
  byClient: DashboardMetricItem[];
  byTechnician: DashboardMetricItem[];
  evolution: ReportEvolutionItem[];
  items: TicketListItem[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}
