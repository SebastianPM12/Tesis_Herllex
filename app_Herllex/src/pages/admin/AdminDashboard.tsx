import { AlertTriangle, CheckCircle2, Clock3, Flame, Hourglass, LifeBuoy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import { CategoryBadge, PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { StatCard } from "../../components/dashboard/StatCard";
import { getDashboardStats, getTickets } from "../../services/api";
import type { Ticket } from "../../types/ticket";
import { toChartData } from "../../utils/formatters";

const colors = ["#2563eb", "#10b981", "#f59e0b", "#e11d48", "#7c3aed", "#0891b2"];

export default function AdminDashboard() {
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getDashboardStats>> | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getDashboardStats("admin"), getTickets()])
      .then(([statsResponse, ticketsResponse]) => {
        if (!active) return;
        setStats(statsResponse);
        setTickets(ticketsResponse);
      })
      .catch(() => setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const byStatus = useMemo(() => (stats ? toChartData(stats.byStatus) : []), [stats]);
  const byCategory = useMemo(() => (stats ? toChartData(stats.byCategory) : []), [stats]);
  const byPriority = useMemo(() => (stats ? toChartData(stats.byPriority) : []), [stats]);
  const byMonth = useMemo(() => (stats ? toChartData(stats.byMonth, "month") : []), [stats]);
  const recentTickets = tickets.slice(0, 5);
  const criticalTickets = tickets.filter((ticket) => ticket.prioridadFinal === "Critica").slice(0, 4);

  if (error) return <ErrorState onRetry={() => window.location.reload()} />;

  return (
    <div>
      <PageHeader
        title="Dashboard administrativo"
        description="Vision operativa de incidencias, carga tecnica y tiempos de atencion."
      />

      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, index) => (
            <Skeleton key={index} className="h-36" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
          <StatCard title="Total tickets" value={stats.total} icon={LifeBuoy} tone="blue" />
          <StatCard title="Pendientes" value={stats.pendientes} icon={Clock3} tone="amber" />
          <StatCard title="Asignados" value={stats.asignados} icon={Hourglass} tone="violet" />
          <StatCard title="En proceso" value={stats.enProceso} icon={Hourglass} tone="blue" />
          <StatCard title="Resueltos" value={stats.resueltos} icon={CheckCircle2} tone="green" />
          <StatCard title="Criticos" value={stats.criticos} icon={Flame} tone="rose" />
          <StatCard title="Primera respuesta" value={stats.primeraRespuestaPromedio} icon={AlertTriangle} tone="slate" />
        </div>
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
            <div className="divide-y divide-slate-100">
              {recentTickets.map((ticket) => (
                <article key={ticket.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-950">{ticket.codigo}</span>
                      <StatusBadge status={ticket.estado} />
                      <CategoryBadge category={ticket.categoriaFinal} />
                    </div>
                    <p className="mt-2 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
                    <p className="text-sm text-slate-500">{ticket.cliente} - {ticket.sistema}</p>
                  </div>
                  <PriorityBadge priority={ticket.prioridadFinal} />
                </article>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Tickets criticos" />
          <CardBody className="p-0">
            <div className="divide-y divide-slate-100">
              {criticalTickets.map((ticket) => (
                <article key={ticket.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-950">{ticket.codigo}</span>
                    <StatusBadge status={ticket.estado} />
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-800">{ticket.titulo}</p>
                  <p className="mt-1 text-sm text-slate-500">{ticket.responsable}</p>
                </article>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
