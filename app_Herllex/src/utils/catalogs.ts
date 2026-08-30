import type { SupportArea, TicketCategory, TicketPriority, TicketStatus } from "../types/ticket";

export const ticketStatuses: TicketStatus[] = ["Pendiente", "Asignado", "En proceso", "Resuelto", "Cerrado"];
export const ticketPriorities: TicketPriority[] = ["Critica", "Alta", "Media", "Baja"];
export const ticketCategories: TicketCategory[] = ["Error", "Consulta", "Requerimiento", "Configuracion"];
export const supportAreas: SupportArea[] = ["Frontend", "Backend", "Base de datos", "Soporte"];

export const systems = ["Sistema Automotriz", "Sistema Comercial", "Sistema Administrativo"];

export const systemModules: Record<string, string[]> = {
  "Sistema Automotriz": ["Clientes", "Vehiculos", "Ordenes de servicio", "Facturacion", "Reportes", "Usuarios"],
  "Sistema Comercial": ["Ventas", "Facturacion", "Inventario", "Reportes", "Usuarios"],
  "Sistema Administrativo": ["Inicio de sesion", "Usuarios", "Reportes", "Base de datos", "Configuracion"],
};

export const modules = Array.from(new Set(Object.values(systemModules).flat())).concat("Otros");

export const getModulesBySystem = (system: string) => systemModules[system] ?? modules;
