import { History } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { getTickets } from "../../services/api";
import type { Ticket } from "../../types/ticket";

export default function TechnicianHistory() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    getTickets()
      .then((response) => setTickets(response.filter((ticket) => ticket.responsableId === user?.id)))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [user?.id]);

  const entries = useMemo(
    () =>
      tickets
        .flatMap((ticket) =>
          ticket.historial.map((item) => ({
            ...item,
            codigo: ticket.codigo,
            titulo: ticket.titulo,
          })),
        )
        .sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`)),
    [tickets],
  );

  if (error) return <ErrorState onRetry={() => window.location.reload()} />;

  return (
    <div>
      <PageHeader title="Historial" description="Actividad acumulada de los tickets asignados al tecnico." />
      <Card>
        <CardHeader title="Actividad tecnica" />
        <CardBody>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-16" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <EmptyState title="Sin historial" description="Aun no hay actividad asociada a tus tickets." icon={History} />
          ) : (
            <div className="space-y-4">
              {entries.map((entry) => (
                <article key={entry.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{entry.codigo}</Badge>
                    <span className="text-sm font-semibold text-slate-950">{entry.fecha} {entry.hora}</span>
                    <span className="text-sm text-slate-500">{entry.usuario}</span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-800">{entry.accion}</p>
                  <p className="text-sm text-slate-500">{entry.titulo}</p>
                </article>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
