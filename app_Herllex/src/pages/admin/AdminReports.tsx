import { Activity, AlarmClock, AlertTriangle, CheckCircle2, Clock3, FolderKanban, Hourglass, LifeBuoy, Lock, TimerReset } from "lucide-react";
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
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { StatCard } from "../../components/dashboard/StatCard";
import { getApiErrorMessage, getDashboardStats } from "../../services/api";
import type { DashboardStats, DashboardTimeMetric } from "../../types/dashboard";
import { toChartData } from "../../utils/formatters";

const colors = ["#2563eb", "#10b981", "#f59e0b", "#e11d48", "#7c3aed", "#0891b2"];

export default function AdminReports() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadReports = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getDashboardStats("admin")
      .then(setStats)
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudieron cargar los reportes.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const byStatus = useMemo(() => (stats ? toChartData(stats.byStatus) : []), [stats]);
  const byCategory = useMemo(() => (stats ? toChartData(stats.byCategory) : []), [stats]);
  const byPriority = useMemo(() => (stats ? toChartData(stats.byPriority) : []), [stats]);
  const bySystem = useMemo(() => (stats ? toChartData(stats.bySystem) : []), [stats]);
  const byClient = useMemo(() => (stats ? toChartData(stats.byClient) : []), [stats]);
  const byMonth = useMemo(() => (stats ? toChartData(stats.byMonth, "month") : []), [stats]);
  const byTechnician = useMemo(() => (stats ? toChartData(stats.byTechnician) : []), [stats]);

  if (errorMessage) return <ErrorState message={errorMessage} onRetry={loadReports} />;

  return (
    <div>
      <PageHeader title="Reportes operativos" description="Analiza distribuciones, tiempos de atencion y carga del servicio con datos reales." />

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
          <StatCard title="En proceso" value={stats.enProceso} icon={FolderKanban} tone="blue" />
          <StatCard title="Resueltos" value={stats.resueltos} icon={CheckCircle2} tone="green" />
          <StatCard title="Cerrados" value={stats.cerrados} icon={Lock} tone="slate" />
          <StatCard title="Criticos" value={stats.criticos} icon={AlertTriangle} tone="rose" />
        </div>
      )}

      {loading || !stats ? null : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Clasificacion" value={stats.clasificacionPromedio} icon={Activity} tone="violet" detail={metricDetail(stats.tiempoPromedioClasificacion)} />
          <StatCard title="Asignacion" value={stats.asignacionPromedio} icon={AlarmClock} tone="amber" detail={metricDetail(stats.tiempoPromedioAsignacion)} />
          <StatCard title="Primera respuesta" value={stats.primeraRespuestaPromedio} icon={TimerReset} tone="slate" detail={metricDetail(stats.tiempoPromedioPrimeraRespuesta)} />
          <StatCard title="Resolucion" value={stats.resolucionPromedio} icon={CheckCircle2} tone="green" detail={metricDetail(stats.tiempoPromedioResolucion)} />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <BarPanel title="Tickets por estado" data={byStatus} color="#2563eb" />
        <PiePanel title="Tickets por categoria" data={byCategory} />
        <BarPanel title="Tickets por prioridad" data={byPriority} color="#f59e0b" />
        <BarPanel title="Tickets por sistema" data={bySystem} color="#2563eb" />
        <BarPanel title="Tickets por cliente" data={byClient} color="#10b981" />
        <BarPanel title="Tickets por mes" data={byMonth} color="#7c3aed" xKey="month" />
        <BarPanel title="Tickets por tecnico" data={byTechnician} color="#0891b2" />
      </div>
    </div>
  );
}

function metricDetail(metric: DashboardTimeMetric) {
  const base = `${metric.muestras} muestras`;
  if (metric.descartadosInconsistentes > 0) return `${base}; ${metric.descartadosInconsistentes} descartadas`;
  return base;
}

function BarPanel({
  title,
  data,
  color,
  xKey = "name",
}: {
  title: string;
  data: Array<Record<string, string | number>>;
  color: string;
  xKey?: string;
}) {
  return (
    <ChartPanel title={title}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
          <RechartsTooltip />
          <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartPanel>
  );
}

function PiePanel({ title, data }: { title: string; data: Array<Record<string, string | number>> }) {
  return (
    <ChartPanel title={title}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius={90} label>
            {data.map((entry, index) => (
              <Cell key={String(entry.name)} fill={colors[index % colors.length]} />
            ))}
          </Pie>
          <RechartsTooltip />
        </PieChart>
      </ResponsiveContainer>
    </ChartPanel>
  );
}