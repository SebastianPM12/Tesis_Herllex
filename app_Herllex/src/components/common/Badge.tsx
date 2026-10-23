import type { TicketCategory, TicketPriority, TicketStatus } from "../../types/ticket";
import { cn } from "../../utils/classNames";

type BadgeTone = "blue" | "green" | "amber" | "rose" | "slate" | "violet" | "cyan";

const toneClasses: Record<BadgeTone, string> = {
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/20",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-600/20",
};

const statusTone: Record<TicketStatus, BadgeTone> = {
  Pendiente: "amber",
  Asignado: "violet",
  "En proceso": "blue",
  Resuelto: "green",
  Cerrado: "slate",
};

const priorityTone: Record<TicketPriority, BadgeTone> = {
  Baja: "slate",
  Media: "cyan",
  Alta: "amber",
  Crítica: "rose",
};

const categoryTone: Record<TicketCategory, BadgeTone> = {
  Error: "rose",
  Consulta: "blue",
  Requerimiento: "violet",
  Configuración: "green",
  Mejora: "cyan",
  Seguridad: "amber",
  Rendimiento: "blue",
  Documentación: "slate",
};

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({ children, tone = "slate", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <Badge tone={statusTone[status]}>{status}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return <Badge tone={priorityTone[priority]}>{priority}</Badge>;
}

export function CategoryBadge({ category }: { category: TicketCategory }) {
  return <Badge tone={categoryTone[category]}>{category}</Badge>;
}
