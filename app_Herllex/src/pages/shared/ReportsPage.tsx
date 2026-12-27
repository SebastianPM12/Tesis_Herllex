import { Activity, CheckCircle2, Clock3, Filter, LifeBuoy, RotateCcw, Percent } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { SearchableSelect } from "../../components/common/SearchableSelect";
import { Skeleton } from "../../components/common/Skeleton";
import { ChartPanel } from "../../components/dashboard/ChartPanel";
import { StatCard } from "../../components/dashboard/StatCard";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { useAuth } from "../../context/AuthContext";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import {
  getApiErrorMessage,
  getClients,
  getOperationalReport,
  getSystems,
  getTechnicians,
  getTicketCategories,
  getTicketPriorities,
  getTicketStatuses,
} from "../../services/api";
import type { DashboardMetricItem } from "../../types/dashboard";
import type { OperationalReport, ReportFilters } from "../../types/report";
import type { ManagedSystem } from "../../types/system";
import type { TicketCatalogOption, TicketPriority, TicketStatus } from "../../types/ticket";
import type { User, UserRole } from "../../types/user";
import { formatDate, formatDurationMinutes } from "../../utils/formatters";

const chartColors = ["#2563eb", "#10b981", "#f59e0b", "#e11d48", "#7c3aed", "#0891b2"];
const initialFilters: ReportFilters = { page: 1, pageSize: 10, sortBy: "fecha_creacion", sortDirection: "desc" };

interface Catalogs {
  statuses: TicketCatalogOption[];
  priorities: TicketCatalogOption[];
  categories: TicketCatalogOption[];
  systems: ManagedSystem[];
  clients: Array<{ id: string; nombre: string }>;
  technicians: User[];
}

const emptyCatalogs: Catalogs = { statuses: [], priorities: [], categories: [], systems: [], clients: [], technicians: [] };

export default function ReportsPage({ role }: { role: UserRole }) {
  const { user } = useAuth();
  const [draft, setDraft] = useState<ReportFilters>(initialFilters);
  const [filters, setFilters] = useState<ReportFilters>(initialFilters);
  const [report, setReport] = useState<OperationalReport | null>(null);
  const [catalogs, setCatalogs] = useState<Catalogs>(emptyCatalogs);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadCatalogs = async () => {
      try {
        const [statuses, priorities, categories, systems, clients, technicians] = await Promise.all([
          getTicketStatuses(),
          getTicketPriorities(),
          getTicketCategories(),
          getSystems(role === "cliente" ? { clienteId: user?.clientId, activo: true } : {}),
          role === "admin" ? getClients({ activo: true }) : Promise.resolve([]),
          role === "admin" || role === "supervisor" ? getTechnicians() : Promise.resolve([]),
        ]);
        setCatalogs({ statuses, priorities, categories, systems, clients, technicians });
      } catch (requestError) {
        setError(getApiErrorMessage(requestError, "No se pudieron cargar los filtros del reporte."));
      }
    };
    loadCatalogs();
  }, [role, user?.clientId]);

  const loadReport = useCallback(() => {
    setLoading(true);
    setError(null);
    getOperationalReport(filters)
      .then(setReport)
      .catch((requestError) => setError(getApiErrorMessage(requestError, "No se pudo generar el reporte.")))
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => loadReport(), [loadReport]);
  useTicketDataRefresh(loadReport, 60_000);

  const updateDraft = (key: keyof ReportFilters, value: string) => setDraft((current) => ({ ...current, [key]: value || undefined }));
  const statusData = useMemo(() => chartData(report?.byStatus ?? []), [report]);
  const priorityData = useMemo(() => chartData(report?.byPriority ?? []), [report]);
  const categoryData = useMemo(() => chartData(report?.byCategory ?? []), [report]);
  const systemData = useMemo(() => chartData(report?.bySystem ?? []), [report]);
  const clientData = useMemo(() => chartData(report?.byClient ?? []), [report]);
  const technicianData = useMemo(() => chartData(report?.byTechnician ?? []), [report]);

  if (error && !report) return <ErrorState message={error} onRetry={loadReport} />;

  return (
    <div>
      <PageHeader title="Reportes operativos" description="Consulta resultados por periodo y analiza el detalle dentro de tu alcance." />

      <Card className="mb-5">
        <CardHeader title="Filtros" />
        <CardBody>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <FormField label="Desde"><input type="date" className={inputClassName} value={draft.dateFrom ?? ""} onChange={(event) => updateDraft("dateFrom", event.target.value)} /></FormField>
            <FormField label="Hasta"><input type="date" className={inputClassName} value={draft.dateTo ?? ""} onChange={(event) => updateDraft("dateTo", event.target.value)} /></FormField>
            <FilterSelect label="Estado" value={draft.statusId} options={catalogOptions(catalogs.statuses)} onChange={(value) => updateDraft("statusId", value)} />
            <FilterSelect label="Prioridad" value={draft.priorityId} options={catalogOptions(catalogs.priorities)} onChange={(value) => updateDraft("priorityId", value)} />
            <FilterSelect label="Categoria" value={draft.categoryId} options={catalogOptions(catalogs.categories)} onChange={(value) => updateDraft("categoryId", value)} />
            <FilterSelect label="Sistema" value={draft.systemId} options={catalogs.systems.map((item) => ({ value: item.id, label: item.nombre }))} onChange={(value) => updateDraft("systemId", value)} />
            {role === "admin" ? <FilterSelect label="Cliente" value={draft.clientId} options={catalogs.clients.map((item) => ({ value: item.id, label: item.nombre }))} onChange={(value) => updateDraft("clientId", value)} /> : null}
            {role === "admin" || role === "supervisor" ? <FilterSelect label="Tecnico" value={draft.technicianId} options={catalogs.technicians.map((item) => ({ value: item.id, label: item.nombre }))} onChange={(value) => updateDraft("technicianId", value)} /> : null}
            <FilterSelect
              label="Orden"
              value={`${draft.sortBy ?? "fecha_creacion"}:${draft.sortDirection ?? "desc"}`}
              options={[
                { value: "fecha_creacion:desc", label: "Mas recientes" },
                { value: "fecha_creacion:asc", label: "Mas antiguos" },
                { value: "codigo:asc", label: "Codigo ascendente" },
                { value: "fecha_resolucion:desc", label: "Resolucion reciente" },
              ]}
              onChange={(value) => {
                const [sortBy, sortDirection] = value.split(":") as [ReportFilters["sortBy"], ReportFilters["sortDirection"]];
                setDraft((current) => ({ ...current, sortBy, sortDirection }));
              }}
            />
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setDraft(initialFilters); setFilters(initialFilters); }}>Limpiar</Button>
            <Button type="button" icon={<Filter className="h-4 w-4" />} onClick={() => setFilters({ ...draft, page: 1, pageSize: 10 })}>Aplicar filtros</Button>
          </div>
          {error ? <p className="mt-3 text-sm font-medium text-rose-600">{error}</p> : null}
        </CardBody>
      </Card>

      {loading && !report ? <ReportSkeleton /> : report ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <StatCard title="Creados" value={report.summary.created} icon={LifeBuoy} tone="blue" />
            <StatCard title="Activos" value={report.summary.active} icon={Activity} tone="amber" />
            <StatCard title="Estado RESUELTO" value={report.summary.resolved} icon={CheckCircle2} tone="green" />
            <StatCard title="Estado CERRADO" value={report.summary.closed} icon={CheckCircle2} tone="slate" />
            <StatCard title="Tiempo promedio de resolución (TPR)" value={formatDurationMinutes(report.summary.averageResolution.promedioMinutos)} icon={Clock3} tone="violet" detail={`${report.summary.averageResolution.muestras} muestras válidas`} />
            <StatCard title="Ratio de resolución (RRI)" value={report.summary.resolutionRatio.percentage === null ? "Sin datos" : `${report.summary.resolutionRatio.percentage.toLocaleString("es-PE", { maximumFractionDigits: 2 })} %`} icon={Percent} tone="green" detail={`${report.summary.resolutionRatio.resolved} de ${report.summary.resolutionRatio.total} tickets (RESUELTO + CERRADO)`} />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <MetricBar title="Tickets por estado" data={statusData} color="#2563eb" />
            <MetricPie title="Tickets por prioridad" data={priorityData} />
            <MetricBar title="Tickets por categoria" data={categoryData} color="#10b981" />
            <MetricBar title="Tickets por sistema" data={systemData} color="#0891b2" />
            {role === "admin" || role === "supervisor" ? <MetricBar title="Tickets por tecnico" data={technicianData} color="#7c3aed" /> : null}
            {role === "admin" ? <MetricBar title="Tickets por cliente" data={clientData} color="#f59e0b" /> : null}
            <ChartPanel title="Creados y resueltos por periodo">
              {report.evolution.length === 0 ? <ChartEmpty /> : (
                <ResponsiveContainer width="100%" height="100%"><LineChart data={report.evolution}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="period" tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><RechartsTooltip /><Line type="monotone" dataKey="created" name="Creados" stroke="#2563eb" strokeWidth={2} /><Line type="monotone" dataKey="resolved" name="Resueltos" stroke="#10b981" strokeWidth={2} /></LineChart></ResponsiveContainer>
              )}
            </ChartPanel>
          </div>

          <ReportTable
            role={role}
            report={report}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </>
      ) : null}
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value?: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }) {
  return <FormField label={label}><SearchableSelect value={value ?? ""} options={[{ value: "", label: "Todos" }, ...options]} onChange={onChange} searchPlaceholder={`Buscar ${label.toLowerCase()}...`} /></FormField>;
}

function catalogOptions(items: TicketCatalogOption[]) {
  return items.map((item) => ({ value: item.id, label: item.label }));
}

function chartData(items: DashboardMetricItem[]) {
  return items.map((item) => ({ name: humanize(item.nombre), value: item.total }));
}

function humanize(value: string) {
  return value.toLowerCase().split("_").map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`).join(" ");
}

function MetricBar({ title, data, color }: { title: string; data: Array<{ name: string; value: number }>; color: string }) {
  return <ChartPanel title={title}>{data.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><RechartsTooltip /><Bar dataKey="value" fill={color} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer>}</ChartPanel>;
}

function MetricPie({ title, data }: { title: string; data: Array<{ name: string; value: number }> }) {
  return <ChartPanel title={title}>{data.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88}>{data.map((item, index) => <Cell key={item.name} fill={chartColors[index % chartColors.length]} />)}</Pie><RechartsTooltip /></PieChart></ResponsiveContainer>}</ChartPanel>;
}

function ChartEmpty() {
  return <div className="flex h-full items-center justify-center text-sm text-slate-500">Sin datos para el periodo seleccionado.</div>;
}

function ReportTable({ role, report, onPageChange }: { role: UserRole; report: OperationalReport; onPageChange: (page: number) => void }) {
  return (
    <Card className="mt-5 overflow-hidden">
      <CardHeader title="Detalle del periodo" description={`${report.total} ticket(s) encontrados.`} />
      <CardBody className="p-0">
        <div className="overflow-x-auto">
          <table className="min-w-[1380px] w-full text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500"><tr><th className="px-5 py-3">Codigo</th><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Cliente</th><th className="px-4 py-3">Sistema</th><th className="px-4 py-3">Titulo</th><th className="px-4 py-3">Categoria</th><th className="px-4 py-3">Prioridad</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Tecnico</th><th className="px-4 py-3">Resolucion</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {report.items.length === 0 ? <tr><td colSpan={10} className="px-5 py-10 text-center text-slate-500">No hay tickets para los filtros seleccionados.</td></tr> : report.items.map((ticket) => (
                <tr key={ticket.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-semibold text-blue-700"><Link to={`/${role}/tickets/${ticket.id}`}>{ticket.codigo}</Link></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(ticket.fechaCreacion)}</td><td className="px-4 py-3 text-slate-600">{ticket.cliente}</td><td className="px-4 py-3 text-slate-600">{ticket.sistema}</td><td className="max-w-72 truncate px-4 py-3 font-medium text-slate-900">{ticket.titulo}</td><td className="px-4 py-3 text-slate-600">{ticket.categoriaFinal ?? "Sin clasificar"}</td>
                  <td className="px-4 py-3">{ticket.prioridadFinal ? <PriorityBadge priority={ticket.prioridadFinal as TicketPriority} /> : <span className="text-slate-500">Sin definir</span>}</td>
                  <td className="px-4 py-3"><StatusBadge status={ticket.estado as TicketStatus} /></td><td className="px-4 py-3 text-slate-600">{ticket.tecnico ?? "No asignado"}</td><td className="px-4 py-3 text-slate-500">{ticket.fechaResolucion ? formatDate(ticket.fechaResolucion) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={report.page} totalPages={report.pages} totalItems={report.total} pageSize={report.pageSize} onPageChange={onPageChange} />
      </CardBody>
    </Card>
  );
}

function ReportSkeleton() {
  return <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-28" />)}</div><div className="grid gap-5 xl:grid-cols-2"><Skeleton className="h-80" /><Skeleton className="h-80" /></div></div>;
}
