import { CheckCircle2, Clock3, FolderKanban, LifeBuoy, Lock, TicketCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { StatCard } from "../../components/dashboard/StatCard";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { useAuth } from "../../context/AuthContext";
import { getDashboardStats, getTickets } from "../../services/api";
import type { Ticket } from "../../types/ticket";
import { toChartData } from "../../utils/formatters";

const chartColors = ["#2563eb", "#f59e0b", "#10b981", "#64748b"];

export default function ClientDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getDashboardStats>> | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);

  useEffect(() => {
    let active = true;
    const clientId = user?.clientId ?? "cli-01";
    Promise.all([getDashboardStats("cliente", clientId), getTickets()])
      .then(([statsResponse, ticketResponse]) => {
        if (!active) return;
        setStats(statsResponse);
        setTickets(ticketResponse.filter((ticket) => ticket.clienteId === clientId).slice(0, 5));
      })
      .catch(() => setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [user?.clientId]);

  const statusChart = useMemo(() => (stats ? toChartData(stats.byStatus) : []), [stats]);

  if (error) {
    return <ErrorState onRetry={() => window.location.reload()} />;
  }

  return (
    <div>
      <PageHeader
        title={`Bienvenida, ${user?.nombre ?? "cliente"}`}
        description="Resumen de tus incidencias, prioridades y ultimos movimientos registrados."
      />

      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-36" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard title="Total de tickets" value={stats.total} icon={LifeBuoy} tone="blue" detail="Registrados en tu cuenta" />
          <StatCard title="Abiertos" value={stats.pendientes + stats.asignados + stats.enProceso} icon={Clock3} tone="amber" detail="Pendientes, asignados o en proceso" />
          <StatCard title="En proceso" value={stats.enProceso} icon={FolderKanban} tone="violet" detail="En revision tecnica" />
          <StatCard title="Resueltos" value={stats.resueltos} icon={CheckCircle2} tone="green" detail="Con solucion registrada" />
          <StatCard title="Cerrados" value={stats.cerrados} icon={Lock} tone="slate" detail="Casos finalizados" />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader title="Ultimos tickets registrados" description="Estado, prioridad, fecha y sistema relacionado." />
          <CardBody className="p-0">
            {loading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-14" />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {tickets.map((ticket) => (
                  <article key={ticket.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-950">{ticket.codigo}</span>
                        <StatusBadge status={ticket.estado} />
                        <PriorityBadge priority={ticket.prioridadFinal} />
                      </div>
                      <p className="mt-2 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
                      <p className="text-sm text-slate-500">{ticket.sistema}</p>
                    </div>
                    <span className="text-sm text-slate-500">{ticket.fechaCreacion}</span>
                  </article>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <ChartPanel title="Tickets por estado" description="Distribucion actual de tus incidencias.">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={statusChart} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={4}>
                {statusChart.map((entry, index) => (
                  <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />
                ))}
              </Pie>
              <RechartsTooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>

      <div className="mt-6">
        <ChartPanel title="Actividad por estado" description="Vista rapida para comparar volumen entre etapas.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statusChart}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar dataKey="value" fill="#2563eb" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
    </div>
  );
}
