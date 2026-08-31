export interface ManagedSystem {
  id: string;
  clienteId?: string;
  nombre: string;
  cliente: string;
  descripcion?: string | null;
  activo?: boolean;
  fechaCreacion?: string;
  modulos: string[];
  estado: "Operativo" | "Mantenimiento" | "En revision" | "Activo" | "Inactivo";
  incidencias: number;
}

export interface SystemListFilters {
  clienteId?: string;
  activo?: boolean;
}

export interface SystemCreatePayload {
  cliente_id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

export interface SystemUpdatePayload {
  cliente_id?: number;
  nombre?: string;
  descripcion?: string | null;
  activo?: boolean;
}
