export type UserRole = "cliente" | "admin" | "tecnico";

export interface User {
  id: string;
  nombre: string;
  correo: string;
  rol: UserRole;
  area?: "Frontend" | "Backend" | "Base de datos" | "Soporte" | "Administracion";
  clientId?: string;
  empresa?: string;
  ticketsAsignados?: number;
  estado?: "Activo" | "Inactivo";
}

export interface LoginCredentials {
  correo: string;
  contrasena: string;
  recordar: boolean;
}
