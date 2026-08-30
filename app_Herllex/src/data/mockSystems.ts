import type { ManagedSystem } from "../types/system";

export const mockSystems: ManagedSystem[] = [
  {
    id: "sis-01",
    nombre: "Sistema Automotriz",
    cliente: "Andes Motors",
    modulos: ["Ordenes de servicio", "Facturacion", "Usuarios", "Reportes"],
    estado: "Operativo",
    incidencias: 7,
  },
  {
    id: "sis-02",
    nombre: "Sistema Comercial",
    cliente: "Distribuidora Norte",
    modulos: ["Ventas", "Facturacion", "Reportes", "Inventario"],
    estado: "En revision",
    incidencias: 5,
  },
  {
    id: "sis-03",
    nombre: "Sistema Administrativo",
    cliente: "Grupo Nova",
    modulos: ["Usuarios", "Reportes", "Base de datos", "Configuracion"],
    estado: "Operativo",
    incidencias: 4,
  },
  {
    id: "sis-04",
    nombre: "Portal de Clientes",
    cliente: "Innova Retail",
    modulos: ["Inicio de sesion", "Tickets", "Notificaciones"],
    estado: "Mantenimiento",
    incidencias: 3,
  },
];

