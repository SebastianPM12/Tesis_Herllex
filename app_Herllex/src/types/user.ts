export type UserRole = "cliente" | "admin" | "tecnico" | "supervisor";
export type BackendUserRole = "CLIENTE" | "TECNICO" | "SUPERVISOR_TECNICO" | "ADMINISTRADOR";

export interface UserRoleOption {
  id: number;
  name: BackendUserRole;
  label: string;
  description: string | null;
}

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
  debeCambiarPassword?: boolean;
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
}

export interface ProfileUpdatePayload {
  nombres?: string;
  apellidos?: string;
  correo?: string;
  telefono?: string | null;
}

export interface PasswordChangePayload {
  contrasena_actual: string;
  contrasena_nueva: string;
  contrasena_nueva_confirmacion: string;
}

export interface RequiredPasswordChangePayload {
  contrasena_nueva: string;
  contrasena_nueva_confirmacion: string;
}

export interface PasswordResetResult {
  mensaje: string;
  password_temporal: string;
}
