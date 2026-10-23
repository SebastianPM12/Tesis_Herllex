import type { TicketPriority, TicketStatus } from "../types/ticket";

export const formatDate = (value: string | null) => {
  if (!value) return "Sin registrar";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(/(Z|[+-]\d{2}:\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};


export const formatDurationMinutes = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) return "Sin datos";
  const totalSeconds = Math.max(0, Math.round(value * 60));
  if (totalSeconds < 60) return `${totalSeconds} s`;

  const totalMinutes = Math.round(value);
  if (totalMinutes < 60) return `${totalMinutes} min`;

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
};
export const priorityWeight: Record<TicketPriority, number> = {
  Baja: 1,
  Media: 2,
  Alta: 3,
  Crítica: 4,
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
