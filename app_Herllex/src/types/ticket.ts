export type TicketStatus = "Pendiente" | "Asignado" | "En proceso" | "Resuelto" | "Cerrado";
export type TicketPriority = "Baja" | "Media" | "Alta" | "Critica";
export type TicketCategory = "Error" | "Consulta" | "Requerimiento" | "Configuracion";
export type SupportArea = "Frontend" | "Backend" | "Base de datos" | "Soporte";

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

export interface CreateTicketPayload {
  sistema: string;
  modulo: string;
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
