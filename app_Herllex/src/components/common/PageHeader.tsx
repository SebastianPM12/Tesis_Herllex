import type { LucideIcon } from "lucide-react";
import { BarChart3, Bell, Building2, FilePlus2, History, LayoutDashboard, Settings2, Ticket, UserCircle, UsersRound } from "lucide-react";
import { cn } from "../../utils/classNames";

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: React.ReactNode;
  icon?: LucideIcon;
  tone?: HeaderTone;
  action?: React.ReactNode;
}

type HeaderTone = "blue" | "cyan" | "emerald" | "amber" | "violet" | "rose" | "slate";

interface HeaderStyle {
  icon: LucideIcon;
  tone: HeaderTone;
}

const toneClasses: Record<HeaderTone, { icon: string; rail: string; description: string }> = {
  blue: {
    icon: "border-blue-100 bg-blue-50 text-blue-700",
    rail: "bg-blue-600",
    description: "border-blue-200",
  },
  cyan: {
    icon: "border-cyan-100 bg-cyan-50 text-cyan-700",
    rail: "bg-cyan-600",
    description: "border-cyan-200",
  },
  emerald: {
    icon: "border-emerald-100 bg-emerald-50 text-emerald-700",
    rail: "bg-emerald-600",
    description: "border-emerald-200",
  },
  amber: {
    icon: "border-amber-100 bg-amber-50 text-amber-700",
    rail: "bg-amber-500",
    description: "border-amber-200",
  },
  violet: {
    icon: "border-violet-100 bg-violet-50 text-violet-700",
    rail: "bg-violet-600",
    description: "border-violet-200",
  },
  rose: {
    icon: "border-rose-100 bg-rose-50 text-rose-700",
    rail: "bg-rose-600",
    description: "border-rose-200",
  },
  slate: {
    icon: "border-slate-200 bg-slate-100 text-slate-700",
    rail: "bg-slate-500",
    description: "border-slate-200",
  },
};

function getHeaderStyle(title: string): HeaderStyle {
  const normalized = title.toLowerCase();

  if (normalized.includes("perfil")) return { icon: UserCircle, tone: "slate" };
  if (normalized.includes("notificacion")) return { icon: Bell, tone: "rose" };
  if (normalized.includes("reporte")) return { icon: BarChart3, tone: "violet" };
  if (normalized.includes("usuario")) return { icon: UsersRound, tone: "amber" };
  if (normalized.includes("sistema")) return { icon: Settings2, tone: "cyan" };
  if (normalized.includes("cliente") || normalized.includes("empresa")) return { icon: Building2, tone: "emerald" };
  if (normalized.includes("historial")) return { icon: History, tone: "slate" };
  if (normalized.includes("registrar") || normalized.includes("crear")) return { icon: FilePlus2, tone: "blue" };
  if (normalized.includes("ticket") || normalized.includes("incidencia") || normalized.includes("inc-")) return { icon: Ticket, tone: "blue" };
  return { icon: LayoutDashboard, tone: "blue" };
}

export function PageHeader({ title, description, eyebrow, icon: iconOverride, tone: toneOverride, action }: PageHeaderProps) {
  const { icon: defaultIcon, tone: defaultTone } = getHeaderStyle(title);
  const Icon = iconOverride ?? defaultIcon;
  const tone = toneOverride ?? defaultTone;
  const classes = toneClasses[tone];

  return (
    <section className="mb-6 border-b border-slate-200 pb-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border shadow-sm", classes.icon)}>
            <Icon className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className={cn("mb-3 h-1 w-12 rounded-full", classes.rail)} />
            {eyebrow ? <div className="mb-2 flex flex-wrap items-center gap-2">{eyebrow}</div> : null}
            <h1 className="break-words text-[26px] font-semibold leading-tight text-slate-950">{title}</h1>
            {description ? <p className={cn("mt-3 max-w-4xl border-l-2 pl-3 text-sm leading-6 text-slate-600", classes.description)}>{description}</p> : null}
          </div>
        </div>

        {action ? <div className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0 lg:pb-0.5">{action}</div> : null}
      </div>
    </section>
  );
}
