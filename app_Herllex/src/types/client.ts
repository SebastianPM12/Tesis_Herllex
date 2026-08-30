export interface Client {
  id: string;
  nombre: string;
  empresa: string;
  correo: string;
  sistemas: string[];
  ticketsAbiertos: number;
  estado: "Activo" | "En evaluacion" | "Inactivo";
}

