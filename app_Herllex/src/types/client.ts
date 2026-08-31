export interface Client {
  id: string;
  nombre: string;
  empresa: string;
  correo: string;
  sistemas: string[];
  ticketsAbiertos: number;
  estado: "Activo" | "En evaluacion" | "Inactivo";
  razonSocial?: string;
  ruc?: string | null;
  telefono?: string | null;
  direccion?: string | null;
  activo?: boolean;
  fechaCreacion?: string;
}

export interface ClientListFilters {
  activo?: boolean;
}

export interface ClientCreatePayload {
  razon_social: string;
  ruc: string;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

export interface ClientUpdatePayload {
  razon_social?: string;
  ruc?: string;
  correo?: string | null;
  telefono?: string | null;
  direccion?: string | null;
  activo?: boolean;
}
