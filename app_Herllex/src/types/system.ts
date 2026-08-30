export interface ManagedSystem {
  id: string;
  nombre: string;
  cliente: string;
  modulos: string[];
  estado: "Operativo" | "Mantenimiento" | "En revision";
  incidencias: number;
}

