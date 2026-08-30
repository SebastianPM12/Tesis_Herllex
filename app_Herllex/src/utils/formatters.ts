import type { TicketPriority, TicketStatus } from "../types/ticket";

export const formatDate = (value: string | null) => {
  if (!value) return "Sin registrar";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const priorityWeight: Record<TicketPriority, number> = {
  Baja: 1,
  Media: 2,
  Alta: 3,
  Critica: 4,
};

export const statusProgress: Record<TicketStatus, number> = {
  Pendiente: 2,
  Asignado: 3,
  "En proceso": 5,
  Resuelto: 6,
  Cerrado: 7,
};

export const countBy = <T, K extends keyof T>(items: T[], key: K) => {
  return items.reduce<Record<string, number>>((acc, item) => {
    const label = String(item[key]);
    acc[label] = (acc[label] ?? 0) + 1;
    return acc;
  }, {});
};

export const toChartData = (counts: Record<string, number>, label = "name") => {
  return Object.entries(counts).map(([name, value]) => ({ [label]: name, value }));
};
