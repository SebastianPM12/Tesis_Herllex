import { AlertTriangle, CheckCircle2, Clock3, Hourglass, LifeBuoy, Lock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { StatCard } from "../../components/dashboard/StatCard";
import { getApiErrorMessage, getDashboardStats } from "../../services/api";
import type { DashboardStats } from "../../types/dashboard";
import type { TicketListItem, TicketPriority, TicketStatus } from "../../types/ticket";

export default function SupervisorDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getDashboardStats("supervisor")
      .then(setStats)
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el Dashboard.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (errorMessage) return <ErrorState message={errorMessage} onRetry={loadDashboard} />;

  return (
    <div>
      <PageHeader title="Supervision operativa" description="Revisa la carga global y abre los tickets que requieren coordinacion tecnica." />
      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-36" />)}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
            <StatCard title="Total tickets" value={stats.totalTickets} icon={LifeBuoy} tone="blue" />
            <StatCard title="Pendientes" value={stats.pendientes} icon={Clock3} tone="amber" />
            <StatCard title="Asignados" value={stats.asignados} icon={Hourglass} tone="violet" />
            <StatCard title="En proceso" value={stats.enProceso} icon={Hourglass} tone="blue" />
            <StatCard title="Resueltos" value={stats.resueltos} icon={CheckCircle2} tone="green" />
            <StatCard title="Cerrados" value={stats.cerrados} icon={Lock} tone="slate" />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <TicketLinks title="Tickets recientes" tickets={stats.ticketsRecientes} />
            <TicketLinks title="Tickets criticos" tickets={stats.ticketsCriticos} critical />
          </div>
        </>
      )}
    </div>
  );
}

function TicketLinks({ title, tickets, critical = false }: { title: string; tickets: TicketListItem[]; critical?: boolean }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="p-0">
        {tickets.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No hay tickets para mostrar.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {tickets.map((ticket) => (
              <Link key={ticket.id} to={`/supervisor/tickets/${ticket.id}`} className="block px-5 py-4 transition hover:bg-slate-50">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-950">{ticket.codigo}</span>
                      <StatusBadge status={ticket.estado as TicketStatus} />
                      {critical ? <AlertTriangle className="h-4 w-4 text-rose-600" /> : null}
                    </div>
                    <p className="mt-2 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
                    <p className="text-sm text-slate-500">{ticket.cliente} - {ticket.sistema}</p>
                  </div>
                  {ticket.prioridadFinal ? <PriorityBadge priority={ticket.prioridadFinal as TicketPriority} /> : <Badge tone="slate">Sin definir</Badge>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
