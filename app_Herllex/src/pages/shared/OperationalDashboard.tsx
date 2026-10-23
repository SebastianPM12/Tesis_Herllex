import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Building2, CheckCircle2, Clock3, FolderKanban, LifeBuoy, Settings2, UserRoundCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { DashboardTicketList } from "../../components/dashboard/DashboardTicketList";
import { StatCard } from "../../components/dashboard/StatCard";
import { TechnicianWorkloadTable } from "../../components/dashboard/TechnicianWorkloadTable";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import { getApiErrorMessage, getDashboardStats } from "../../services/api";
import type { DashboardStats } from "../../types/dashboard";
import type { UserRole } from "../../types/user";

const colors = ["#2563eb", "#10b981", "#f59e0b", "#e11d48", "#7c3aed", "#0891b2"];
type Tone = "blue" | "green" | "amber" | "rose" | "violet" | "slate";
interface Kpi { title: string; value: number; icon: LucideIcon; tone: Tone; detail?: string }

const headers: Record<UserRole, { title: string; description: string }> = {
  cliente: { title: "Resumen de soporte", description: "Estado actual de tus incidencias y actividad reciente." },
  tecnico: { title: "Mi operacion tecnica", description: "Carga asignada, prioridades y tickets que requieren atencion." },
  supervisor: { title: "Supervision tecnica", description: "Carga global, pendientes de asignacion y distribucion del equipo." },
  admin: { title: "Operacion de soporte", description: "Panorama global de tickets, capacidad y demanda del servicio." },
};

export default function OperationalDashboard({ role }: { role: UserRole }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(() => {
    if (!hasLoaded.current) setLoading(true);
    setError(null);
    getDashboardStats(role)
      .then((result) => { setStats(result); hasLoaded.current = true; })
      .catch((requestError) => setError(getApiErrorMessage(requestError, "No se pudo cargar el dashboard.")))
      .finally(() => setLoading(false));
  }, [role]);

  useEffect(() => load(), [load]);
  useTicketDataRefresh(load, 60_000);

  const status = useMemo(() => metricRecord(stats?.byStatus), [stats]);
  const priority = useMemo(() => metricRecord(stats?.byPriority), [stats]);
  const category = useMemo(() => metricRecord(stats?.byCategory), [stats]);
  const system = useMemo(() => metricRecord(stats?.bySystem), [stats]);
  const client = useMemo(() => metricRecord(stats?.byClient), [stats]);
  const technician = useMemo(() => metricRecord(stats?.byTechnician), [stats]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  const kpis = stats ? roleKpis(role, stats) : [];

  return (
    <div>
      <PageHeader title={headers[role].title} description={headers[role].description} />
      {loading || !stats ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-28" />)}</div>
      ) : (
        <>
          <div className={`grid gap-3 sm:grid-cols-2 ${kpis.length > 6 ? "xl:grid-cols-7" : "xl:grid-cols-6"}`}>
            {kpis.map((item) => <StatCard key={item.title} {...item} />)}
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <MetricBar title="Tickets por estado" data={status} color="#2563eb" />
            <MetricPie title="Tickets por prioridad" data={priority} />
            <MetricBar title="Tickets por categoria" data={category} color="#10b981" />
            {role !== "tecnico" ? <MetricBar title="Tickets por sistema" data={system} color="#0891b2" /> : <EvolutionChart data={stats.evolution} />}
            {role === "cliente" ? <EvolutionChart data={stats.evolution} /> : null}
            {role === "supervisor" || role === "admin" ? <MetricBar title="Carga activa por tecnico" data={technician} color="#7c3aed" /> : null}
            {role === "supervisor" || role === "admin" ? <EvolutionChart data={stats.evolution} /> : null}
            {role === "admin" ? <MetricBar title="Tickets por cliente" data={client} color="#f59e0b" /> : null}
          </div>

          {role === "supervisor" || role === "admin" ? <div className="mt-5"><TechnicianWorkloadTable items={stats.technicianLoad} /></div> : null}

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <DashboardTicketList title={role === "tecnico" ? "Mis tickets recientes" : "Tickets recientes"} tickets={stats.ticketsRecientes} role={role} />
            <DashboardTicketList title="Requieren atencion" description="Priorizados por estado, asignacion y severidad." tickets={stats.ticketsAtencion} role={role} />
          </div>
        </>
      )}
    </div>
  );
}

function roleKpis(role: UserRole, stats: DashboardStats): Kpi[] {
  if (role === "cliente") return [
    { title: "Total", value: stats.total, icon: LifeBuoy, tone: "blue" },
    { title: "Pendientes", value: stats.pendientes, icon: Clock3, tone: "amber" },
    { title: "En proceso", value: stats.enProceso, icon: FolderKanban, tone: "violet" },
    { title: "Por confirmar", value: stats.resueltos, icon: CheckCircle2, tone: "green" },
    { title: "Cerrados", value: stats.cerrados, icon: CheckCircle2, tone: "slate" },
  ];
  if (role === "tecnico") return [
    { title: "Activos asignados", value: stats.asignados + stats.enProceso, icon: LifeBuoy, tone: "blue" },
    { title: "Pendientes de inicio", value: stats.asignados, icon: Clock3, tone: "amber" },
    { title: "En proceso", value: stats.enProceso, icon: FolderKanban, tone: "violet" },
    { title: "Resueltos", value: stats.resueltos, icon: CheckCircle2, tone: "green" },
    { title: "Alta o crítica", value: stats.altaOCritica, icon: AlertTriangle, tone: "rose" },
  ];
  if (role === "supervisor") return [
    { title: "Activos", value: stats.activos, icon: LifeBuoy, tone: "blue" },
    { title: "Sin asignar", value: stats.sinAsignar, icon: Clock3, tone: "amber" },
    { title: "En proceso", value: stats.enProceso, icon: FolderKanban, tone: "violet" },
    { title: "Por cerrar", value: stats.resueltos, icon: CheckCircle2, tone: "green" },
    { title: "Críticos", value: stats.criticos, icon: AlertTriangle, tone: "rose" },
    { title: "Altos", value: Math.max(0, stats.altaOCritica - stats.criticos), icon: AlertTriangle, tone: "amber" },
    { title: "Técnicos con carga", value: stats.tecnicosConCarga, icon: UserRoundCheck, tone: "slate" },
  ];
  return [
    { title: "Total", value: stats.total, icon: LifeBuoy, tone: "blue" },
    { title: "Activos", value: stats.activos, icon: Clock3, tone: "amber" },
    { title: "Cerrados", value: stats.cerrados, icon: CheckCircle2, tone: "green" },
    { title: "Clientes activos", value: stats.clientesActivos, icon: Building2, tone: "violet" },
    { title: "Sistemas activos", value: stats.sistemasActivos, icon: Settings2, tone: "blue" },
    { title: "Técnicos activos", value: stats.tecnicosActivos, icon: UserRoundCheck, tone: "slate" },
    { title: "Alta o crítica", value: stats.altaOCritica, icon: AlertTriangle, tone: "rose" },
  ];
}

function metricRecord(items: Record<string, number> | undefined) {
  return Object.entries(items ?? {}).map(([name, value]) => ({ name, value }));
}

function MetricBar({ title, data, color }: { title: string; data: Array<{ name: string; value: number }>; color: string }) {
  return <ChartPanel title={title}>{data.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><RechartsTooltip /><Bar dataKey="value" fill={color} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer>}</ChartPanel>;
}

function MetricPie({ title, data }: { title: string; data: Array<{ name: string; value: number }> }) {
  return <ChartPanel title={title}>{data.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88}>{data.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} />)}</Pie><RechartsTooltip /></PieChart></ResponsiveContainer>}</ChartPanel>;
}

function EvolutionChart({ data }: { data: DashboardStats["evolution"] }) {
  return <ChartPanel title="Creados y resueltos por periodo">{data.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="periodo" tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><RechartsTooltip /><Line type="monotone" dataKey="creados" name="Creados" stroke="#2563eb" strokeWidth={2} /><Line type="monotone" dataKey="resueltos" name="Resueltos" stroke="#10b981" strokeWidth={2} /></LineChart></ResponsiveContainer>}</ChartPanel>;
}

function ChartEmpty() {
  return <div className="flex h-full items-center justify-center text-sm text-slate-500">Sin datos disponibles.</div>;
}
