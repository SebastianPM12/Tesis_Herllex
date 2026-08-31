export type TicketStatus = "Pendiente" | "Asignado" | "En proceso" | "Resuelto" | "Cerrado";
export type TicketPriority = "Baja" | "Media" | "Alta" | "Critica";
export type TicketCategory = "Error" | "Consulta" | "Requerimiento" | "Configuracion";
export type SupportArea = "Frontend" | "Backend" | "Base de datos" | "Soporte";
export interface TicketCatalogOption {
  id: string;
  nombre: string;
  label: string;
  descripcion?: string | null;
  activo?: boolean;
  nivel?: number;
  orden?: number;
}

export interface TicketActivity {
  id: string;
  fecha: string;
  hora: string;
  usuario: string;
  accion: string;
}

export interface TicketMessage {
  id: string;
  autor: string;
  rol: "Cliente" | "Tecnico" | "Interno";
  mensaje: string;
  fecha: string;
  hora: string;
  interno?: boolean;
}

export interface TicketAttachment {
  id: string;
  nombre: string;
  tipo: string;
  tamano: string;
}

export interface Ticket {
  id: string;
  codigo: string;
  clienteId: string;
  cliente: string;
  sistemaId: string;
  sistema: string;
  modulo: string;
  titulo: string;
  descripcion: string;
  categoriaPredicha: TicketCategory;
  categoriaFinal: TicketCategory;
  confianzaClasificacion: number;
  prioridadSugerida: TicketPriority;
  prioridadFinal: TicketPriority;
  areaSugerida: SupportArea;
  responsable: string;
  responsableId: string;
  estado: TicketStatus;
  fechaCreacion: string;
  fechaClasificacion: string | null;
  fechaAsignacion: string | null;
  fechaPrimeraRespuesta: string | null;
  fechaResolucion: string | null;
  fechaCierre: string | null;
  fechaUltimaActualizacion: string;
  historial: TicketActivity[];
  mensajes: TicketMessage[];
  archivosAdjuntos: TicketAttachment[];
  solucion?: string;
  mes: string;
}

export interface TicketMessageItem {
  id: string;
  ticketId: string;
  usuarioId: string;
  usuario: string;
  rol: string;
  mensaje: string;
  esInterno: boolean;
  fecha: string;
}

export interface TicketMessageCreatePayload {
  mensaje: string;
  es_interno?: boolean;
}

export interface TicketHistoryItem {
  id: string;
  ticketId: string;
  usuarioId: string | null;
  usuario: string | null;
  tipoEvento: string;
  descripcion: string;
  valorAnterior: string | null;
  valorNuevo: string | null;
  fecha: string;
}
export interface TicketListItem {
  id: string;
  codigo: string;
  clienteId: string;
  cliente: string;
  usuarioCreadorId: string;
  usuarioCreador: string;
  sistemaId: string;
  sistema: string;
  moduloId: string;
  modulo: string | null;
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
  areaSugerida: string | null;
  tecnicoAsignadoId: string | null;
  tecnico: string | null;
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

export type TicketDetail = TicketListItem;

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
  sistema_id: number;
  modulo_id: number;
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