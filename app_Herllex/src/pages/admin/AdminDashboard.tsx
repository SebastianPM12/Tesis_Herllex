import { Activity, AlarmClock, AlertTriangle, CheckCircle2, Clock3, Flame, Hourglass, LifeBuoy, Lock, TimerReset } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, CategoryBadge, PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { StatCard } from "../../components/dashboard/StatCard";
import { getApiErrorMessage, getDashboardStats } from "../../services/api";
import type { DashboardStats, DashboardTimeMetric } from "../../types/dashboard";
import type { TicketCategory, TicketListItem, TicketPriority, TicketStatus } from "../../types/ticket";
import { toChartData } from "../../utils/formatters";

const colors = ["#2563eb", "#10b981", "#f59e0b", "#e11d48", "#7c3aed", "#0891b2"];

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getDashboardStats("admin")
      .then(setStats)
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el Dashboard.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const byStatus = useMemo(() => (stats ? toChartData(stats.byStatus) : []), [stats]);
  const byCategory = useMemo(() => (stats ? toChartData(stats.byCategory) : []), [stats]);
  const byPriority = useMemo(() => (stats ? toChartData(stats.byPriority) : []), [stats]);
  const byMonth = useMemo(() => (stats ? toChartData(stats.byMonth, "month") : []), [stats]);
  const recentTickets = stats?.ticketsRecientes ?? [];
  const criticalTickets = stats?.ticketsCriticos ?? [];

  if (errorMessage) return <ErrorState message={errorMessage} onRetry={loadDashboard} />;

  return (
    <div>
      <PageHeader
        title="Centro de control"
        description="Supervisa volumen, estados, prioridades y tiempos reales de atencion en un solo lugar."
      />

      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, index) => (
            <Skeleton key={index} className="h-36" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
            <StatCard title="Total tickets" value={stats.total} icon={LifeBuoy} tone="blue" />
            <StatCard title="Pendientes" value={stats.pendientes} icon={Clock3} tone="amber" />
            <StatCard title="Asignados" value={stats.asignados} icon={Hourglass} tone="violet" />
            <StatCard title="En proceso" value={stats.enProceso} icon={Hourglass} tone="blue" />
            <StatCard title="Resueltos" value={stats.resueltos} icon={CheckCircle2} tone="green" />
            <StatCard title="Cerrados" value={stats.cerrados} icon={Lock} tone="slate" />
            <StatCard title="Criticos" value={stats.criticos} icon={Flame} tone="rose" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Clasificacion" value={stats.clasificacionPromedio} icon={Activity} tone="violet" detail={metricDetail(stats.tiempoPromedioClasificacion)} />
            <StatCard title="Asignacion" value={stats.asignacionPromedio} icon={AlarmClock} tone="amber" detail={metricDetail(stats.tiempoPromedioAsignacion)} />
            <StatCard title="Primera respuesta" value={stats.primeraRespuestaPromedio} icon={TimerReset} tone="slate" detail={metricDetail(stats.tiempoPromedioPrimeraRespuesta)} />
            <StatCard title="Resolucion" value={stats.resolucionPromedio} icon={CheckCircle2} tone="green" detail={metricDetail(stats.tiempoPromedioResolucion)} />
          </div>
        </>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ChartPanel title="Tickets por estado">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byStatus}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar dataKey="value" fill="#2563eb" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Tickets por categoria">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={byCategory} dataKey="value" nameKey="name" outerRadius={90} label>
                {byCategory.map((entry, index) => (
                  <Cell key={entry.name} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <RechartsTooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Tickets por prioridad">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byPriority}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar dataKey="value" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Tickets registrados por mes">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={byMonth}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Line type="monotone" dataKey="value" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader title="Tickets recientes" />
          <CardBody className="p-0">
            <TicketListEmptyAware tickets={recentTickets} variant="recent" />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Tickets criticos" />
          <CardBody className="p-0">
            <TicketListEmptyAware tickets={criticalTickets} variant="critical" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function metricDetail(metric: DashboardTimeMetric) {
  const base = `${metric.muestras} muestras`;
  if (metric.descartadosInconsistentes > 0) {
    return `${base}; ${metric.descartadosInconsistentes} descartadas`;
  }
  return base;
}

function TicketListEmptyAware({ tickets, variant }: { tickets: TicketListItem[]; variant: "recent" | "critical" }) {
  if (tickets.length === 0) {
    return <p className="px-5 py-8 text-sm text-slate-500">No hay tickets para mostrar.</p>;
  }

  return (
    <div className="divide-y divide-slate-100">
      {tickets.map((ticket) => (
        <article key={ticket.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-950">{ticket.codigo}</span>
              <StatusBadge status={ticket.estado as TicketStatus} />
              {variant === "recent" ? <CategoryPill ticket={ticket} /> : null}
            </div>
            <p className="mt-2 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
            <p className="text-sm text-slate-500">{ticket.cliente} - {ticket.sistema}</p>
          </div>
          <PriorityPill ticket={ticket} />
        </article>
      ))}
    </div>
  );
}

function CategoryPill({ ticket }: { ticket: TicketListItem }) {
  if (!ticket.categoriaFinal) return <Badge tone="slate">Sin clasificar</Badge>;
  return <CategoryBadge category={ticket.categoriaFinal as TicketCategory} />;
}

function PriorityPill({ ticket }: { ticket: TicketListItem }) {
  if (!ticket.prioridadFinal) return <Badge tone="slate">Sin definir</Badge>;
  return <PriorityBadge priority={ticket.prioridadFinal as TicketPriority} />;
}