export interface SystemClientSummary {
  associationId: string;
  clientId: string;
  client: string;
  active: boolean;
}

export interface ManagedSystem {
  id: string;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
  fechaCreacion?: string;
  clientes: SystemClientSummary[];
  estado: "Operativo" | "Mantenimiento" | "En revision" | "Activo" | "Inactivo";
  incidencias: number;
}

export interface SystemListFilters {
  clienteId?: string;
  activo?: boolean;
}

export interface SystemCreatePayload {
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

export interface SystemUpdatePayload {
  nombre?: string;
  descripcion?: string | null;
  activo?: boolean;
}

export interface ClientSystemAssociation {
  id: string;
  clientId: string;
  client: string;
  systemId: string;
  system: string;
  active: boolean;
  createdAt: string;
}

export interface ClientSystemAssociationCreatePayload {
  cliente_id: number;
  sistema_id: number;
  activo?: boolean;
}
