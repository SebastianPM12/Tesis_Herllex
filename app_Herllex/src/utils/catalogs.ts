import type { TicketCategory, TicketPriority, TicketStatus } from "../types/ticket";

export const ticketStatuses: TicketStatus[] = ["Pendiente", "Asignado", "En proceso", "Resuelto", "Cerrado"];
export const ticketPriorities: TicketPriority[] = ["Crítica", "Alta", "Media", "Baja"];
export const ticketCategories: TicketCategory[] = [
  "Error",
  "Consulta",
  "Requerimiento",
  "Configuración",
  "Mejora",
  "Seguridad",
  "Rendimiento",
  "Documentación",
];
