import type { Client } from "../types/client";

export const mockClients: Client[] = [
  {
    id: "cli-01",
    nombre: "Mariana Salazar",
    empresa: "Andes Motors",
    correo: "mariana.salazar@andesmotors.pe",
    sistemas: ["Sistema Automotriz", "Sistema Administrativo"],
    ticketsAbiertos: 4,
    estado: "Activo",
  },
  {
    id: "cli-02",
    nombre: "Jorge Paredes",
    empresa: "Distribuidora Norte",
    correo: "jparedes@dnorte.com",
    sistemas: ["Sistema Comercial"],
    ticketsAbiertos: 2,
    estado: "Activo",
  },
  {
    id: "cli-03",
    nombre: "Elena Ruiz",
    empresa: "Grupo Nova",
    correo: "eruiz@gruponova.com",
    sistemas: ["Sistema Administrativo", "Sistema Comercial"],
    ticketsAbiertos: 3,
    estado: "Activo",
  },
  {
    id: "cli-04",
    nombre: "Carlos Aguirre",
    empresa: "Servicios Kuntur",
    correo: "caguirre@kuntur.pe",
    sistemas: ["Sistema Automotriz"],
    ticketsAbiertos: 1,
    estado: "En evaluacion",
  },
  {
    id: "cli-05",
    nombre: "Rosa Villanueva",
    empresa: "Innova Retail",
    correo: "rvillanueva@innovaretail.pe",
    sistemas: ["Sistema Comercial", "Sistema Administrativo"],
    ticketsAbiertos: 2,
    estado: "Activo",
  },
  {
    id: "cli-06",
    nombre: "Miguel Caceres",
    empresa: "Finanzas Altum",
    correo: "mcaceres@altum.pe",
    sistemas: ["Sistema Administrativo"],
    ticketsAbiertos: 0,
    estado: "Inactivo",
  },
];

