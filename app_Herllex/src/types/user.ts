export type UserRole = "cliente" | "admin" | "tecnico";
export type BackendUserRole = "CLIENTE" | "TECNICO" | "ADMINISTRADOR";

export interface User {
  id: string;
  nombre: string;
  correo: string;
  rol: UserRole;
  backendRol?: BackendUserRole;
  rolId?: number;
  nombres?: string;
  apellidos?: string;
  telefono?: string;
  activo?: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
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

export interface UserListFilters {
  rol?: BackendUserRole;
  activo?: boolean;
}

export interface UserCreatePayload {
  cliente_id: number | null;
  rol_id: number;
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string | null;
  activo: boolean;
  contrasena: string;
}

export interface UserUpdatePayload {
  cliente_id?: number | null;
  rol_id?: number;
  nombres?: string;
  apellidos?: string;
  correo?: string;
  telefono?: string | null;
  activo?: boolean;
  contrasena?: string;
}
