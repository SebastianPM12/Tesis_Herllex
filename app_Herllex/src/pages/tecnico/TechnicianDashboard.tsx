import { AlertTriangle, CheckCircle2, Clock3, FolderKanban, LifeBuoy, MessageSquareReply, TimerReset } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { StatCard } from "../../components/dashboard/StatCard";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage, getDashboardStats } from "../../services/api";
import type { DashboardStats, DashboardTimeMetric } from "../../types/dashboard";
import type { TicketListItem, TicketPriority, TicketStatus } from "../../types/ticket";
import { toChartData } from "../../utils/formatters";

const colors = ["#2563eb", "#f59e0b", "#10b981", "#64748b"];

export default function TechnicianDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getDashboardStats("tecnico")
      .then(setStats)
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el Dashboard.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const byStatus = useMemo(() => (stats ? toChartData(stats.byStatus) : []), [stats]);
  const byPriority = useMemo(() => (stats ? toChartData(stats.byPriority) : []), [stats]);
  const recentTickets = stats?.ticketsRecientes ?? [];
  const criticalTickets = stats?.ticketsCriticos ?? [];

  if (errorMessage) return <ErrorState message={errorMessage} onRetry={loadDashboard} />;

  return (
    <div>
      <PageHeader
        title="Mi tablero tecnico"
        description="Revisa tu carga asignada, prioridades activas y tiempos de respuesta."
        action={
          <Link to="/tecnico/tickets">
            <Button icon={<MessageSquareReply className="h-4 w-4" />} type="button">
              Ver asignados
            </Button>
          </Link>
        }
      />

      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-36" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <StatCard title="Tickets asignados" value={stats.ticketsAsignados} icon={LifeBuoy} tone="blue" />
          <StatCard title="Asignados" value={stats.asignados} icon={Clock3} tone="amber" />
          <StatCard title="En proceso" value={stats.enProceso} icon={FolderKanban} tone="violet" />
          <StatCard title="Resueltos" value={stats.resueltos} icon={CheckCircle2} tone="green" />
          <StatCard title="Criticos" value={stats.criticos} icon={AlertTriangle} tone="rose" />
          <StatCard title="Primera respuesta" value={stats.primeraRespuestaPromedio} icon={TimerReset} tone="slate" detail={metricDetail(stats.tiempoPromedioPrimeraRespuesta)} />
        </div>
      )}

      {loading || !stats ? null : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard title="Asignacion" value={stats.asignacionPromedio} icon={Clock3} tone="amber" detail={metricDetail(stats.tiempoPromedioAsignacion)} />
          <StatCard title="Resolucion" value={stats.resolucionPromedio} icon={CheckCircle2} tone="green" detail={metricDetail(stats.tiempoPromedioResolucion)} />
          <StatCard title="Clasificacion" value={stats.clasificacionPromedio} icon={FolderKanban} tone="violet" detail={metricDetail(stats.tiempoPromedioClasificacion)} />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader title="Mis tickets recientes" description="Ultimos tickets asignados a tu bandeja." />
          <CardBody className="p-0">
            <TicketLinks tickets={recentTickets} />
          </CardBody>
        </Card>

        <ChartPanel title="Asignados por estado">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={4}>
                {byStatus.map((entry, index) => (
                  <Cell key={entry.name} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <RechartsTooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>

      <Card className="mt-6">
        <CardHeader title="Tickets criticos asignados" description="Incidencias de mayor prioridad bajo tu responsabilidad." />
        <CardBody className="p-0">
          <TicketLinks tickets={criticalTickets} />
        </CardBody>
      </Card>

      <div className="mt-6">
        <ChartPanel title="Asignados por prioridad">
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
      </div>
    </div>
  );
}

function metricDetail(metric: DashboardTimeMetric) {
  const base = `${metric.muestras} muestras`;
  if (metric.descartadosInconsistentes > 0) return `${base}; ${metric.descartadosInconsistentes} descartadas`;
  return base;
}

function TicketLinks({ tickets }: { tickets: TicketListItem[] }) {
  if (tickets.length === 0) {
    return <p className="px-5 py-8 text-sm text-slate-500">No hay tickets para mostrar.</p>;
  }

  return (
    <div className="divide-y divide-slate-100">
      {tickets.map((ticket) => (
        <Link key={ticket.id} to={`/tecnico/tickets/${ticket.id}`} className="block px-5 py-4 transition hover:bg-slate-50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-950">{ticket.codigo}</span>
                <StatusBadge status={ticket.estado as TicketStatus} />
              </div>
              <p className="mt-2 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
              <p className="text-sm text-slate-500">{ticket.cliente} - {ticket.sistema}</p>
            </div>
            <PriorityPill ticket={ticket} />
          </div>
        </Link>
      ))}
    </div>
  );
}

function PriorityPill({ ticket }: { ticket: TicketListItem }) {
  if (!ticket.prioridadFinal) return <Badge tone="slate">Sin definir</Badge>;
  return <PriorityBadge priority={ticket.prioridadFinal as TicketPriority} />;
}