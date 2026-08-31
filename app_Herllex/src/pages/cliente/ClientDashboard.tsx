import { CheckCircle2, Clock3, FolderKanban, LifeBuoy, Lock } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { Badge, PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatCard } from "../../components/dashboard/StatCard";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage, getDashboardStats } from "../../services/api";
import type { DashboardStats } from "../../types/dashboard";
import type { TicketListItem, TicketPriority, TicketStatus } from "../../types/ticket";
import { formatDate, toChartData } from "../../utils/formatters";

const chartColors = ["#2563eb", "#f59e0b", "#10b981", "#64748b"];

export default function ClientDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getDashboardStats("cliente")
      .then(setStats)
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el Dashboard.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const statusChart = useMemo(() => (stats ? toChartData(stats.byStatus) : []), [stats]);
  const recentTickets = stats?.ticketsRecientes ?? [];

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={loadDashboard} />;
  }

  return (
    <div>
      <PageHeader
        title="Resumen de soporte"
        description="Consulta el estado de tus incidencias y los ultimos movimientos de atencion."
      />

      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-36" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard title="Total de tickets" value={stats.total} icon={LifeBuoy} tone="blue" detail="Registrados por tu usuario" />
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
              <RecentTickets tickets={recentTickets} />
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

function RecentTickets({ tickets }: { tickets: TicketListItem[] }) {
  if (tickets.length === 0) {
    return <p className="px-5 py-8 text-sm text-slate-500">No tienes tickets registrados.</p>;
  }

  return (
    <div className="divide-y divide-slate-100">
      {tickets.map((ticket) => (
        <article key={ticket.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-950">{ticket.codigo}</span>
              <StatusBadge status={ticket.estado as TicketStatus} />
              <PriorityPill ticket={ticket} />
            </div>
            <p className="mt-2 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
            <p className="text-sm text-slate-500">{ticket.sistema}</p>
          </div>
          <span className="text-sm text-slate-500">{formatDate(ticket.fechaCreacion)}</span>
        </article>
      ))}
    </div>
  );
}

function PriorityPill({ ticket }: { ticket: TicketListItem }) {
  if (!ticket.prioridadFinal) return <Badge tone="slate">Sin definir</Badge>;
  return <PriorityBadge priority={ticket.prioridadFinal as TicketPriority} />;
}