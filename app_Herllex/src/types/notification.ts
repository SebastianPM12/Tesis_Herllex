export type NotificationType =
  | "ticket_creado"
  | "ticket_asignado"
  | "ticket_critico"
  | "ticket_actualizado"
  | "nueva_respuesta"
  | "ticket_en_proceso"
  | "ticket_resuelto"
  | "ticket_cerrado";

export interface Notification {
  id: string;
  usuarioId: string;
  titulo: string;
  mensaje: string;
  tipo: NotificationType;
  ticketId: string;
  leida: boolean;
  fecha: string;
}
