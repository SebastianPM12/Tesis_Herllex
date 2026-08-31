export interface ManagedModule {
  id: string;
  sistemaId: string;
  sistema: string;
  clienteId?: string;
  cliente?: string | null;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
  estado: "Activo" | "Inactivo";
}

export interface ModuleListFilters {
  sistemaId?: string;
  activo?: boolean;
}

export interface ModuleCreatePayload {
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

export interface ModuleUpdatePayload {
  sistema_id?: number;
  nombre?: string;
  descripcion?: string | null;
  activo?: boolean;
}