export type TicketStatus = "Pendiente" | "Asignado" | "En proceso" | "Resuelto" | "Cerrado";
export type TicketPriority = "Baja" | "Media" | "Alta" | "Crítica";
export type TicketCategory =
  | "Error"
  | "Requerimiento"
  | "Configuración"
  | "Mejora"
  | "Seguridad"
  | "Rendimiento"
  | "Documentación";
export interface TicketCatalogOption {
  id: string;
  nombre: string;
  label: string;
  descripcion?: string | null;
  activo?: boolean;
  nivel?: number;
  orden?: number;
}

export interface TicketHistoryItem {
  id: string;
  ticketId: string;
  usuarioId: string | null;
  usuario: string | null;
  tipoEventoCodigo: string;
  tipoEvento: string;
  descripcion: string;
  valorAnterior: string | null;
  valorNuevo: string | null;
  fecha: string;
}

export interface TicketMlReviewItem {
  id: string;
  ticketId: string;
  supervisorId: string;
  supervisorName: string;
  result: "VALIDADO" | "CORREGIDO";
  categoryBeforeId: string | null;
  categoryBeforeName: string | null;
  categoryAfterId: string;
  categoryAfterName: string;
  priorityBeforeId: string | null;
  priorityBeforeName: string | null;
  priorityAfterId: string;
  priorityAfterName: string;
  technicianBeforeId: string | null;
  technicianBeforeName: string | null;
  technicianAfterId: string;
  technicianAfterName: string;
  reviewedAt: string;
}

export interface TicketAttachment {
  id: string;
  ticketId: string;
  userId: string;
  user: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}
export interface TicketListItem {
  id: string;
  codigo: string;
  esHistorico: boolean;
  clienteId: string;
  cliente: string;
  usuarioCreadorId: string;
  usuarioCreador: string;
  sistemaId: string;
  sistema: string;
  titulo: string;
  descripcion: string;
  categoriaPredichaId: string | null;
  categoriaPredicha: string | null;
  categoriaFinalId: string | null;
  categoriaFinal: string | null;
  confianzaClasificacion: number | null;
  prioridadSugeridaId: string | null;
  prioridadSugerida: string | null;
  prioridadFinalId: string | null;
  prioridadFinal: string | null;
  tecnicoAsignadoId: string | null;
  tecnico: string | null;
  tecnicoSugeridoId: string | null;
  tecnicoSugerido: string | null;
  responsableId: string;
  responsable: string;
  estadoId: string;
  estado: string;
  solucion: string | null;
  fechaCreacion: string;
  fechaClasificacion: string | null;
  fechaAsignacion: string | null;
  fechaPrimeraRespuesta: string | null;
  fechaResolucion: string | null;
  fechaCierre: string | null;
  fechaUltimaActualizacion: string;
}

export type TicketDetail = TicketListItem & { conformidadCorregibleHasta: string | null; historial: TicketHistoryItem[] };

export interface TicketListFilters {
  page?: number;
  pageSize?: number;
  estado?: string;
  prioridad?: string;
  categoria?: string;
  cliente?: string;
  sistema?: string;
  tecnico?: string;
  fecha?: string;
  texto?: string;
}

export interface TicketListResult {
  items: TicketListItem[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface CreateTicketPayload {
  cliente_id?: number;
  sistema_id: number;
  titulo: string;
  descripcion: string;
}

export interface UpdateTicketPayload {
  categoriaFinal?: TicketCategory;
  prioridadFinal?: TicketPriority;
  responsable?: string;
  responsableId?: string;
  estado?: TicketStatus;
  solucion?: string;
}
