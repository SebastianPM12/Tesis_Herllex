import { History } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { Skeleton } from "../../components/common/Skeleton";
import { getApiErrorMessage, getTicketHistory, getTicketList } from "../../services/api";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import { formatDate } from "../../utils/formatters";

const pageSize = 10;

export default function TechnicianHistory() {
  const [entries, setEntries] = useState<Array<{ id: string; codigo: string; titulo: string; fecha: string; usuario: string; accion: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const loadTickets = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getTicketList({ page: 1, pageSize: 100 })
      .then(async (firstPage) => {
        const remainingPages = Array.from({ length: Math.max(0, firstPage.pages - 1) }, (_, index) => index + 2);
        const remaining = await Promise.all(remainingPages.map((nextPage) => getTicketList({ page: nextPage, pageSize: 100 })));
        const tickets = [firstPage, ...remaining].flatMap((response) => response.items);
        const histories = await Promise.all(tickets.map(async (ticket) => ({ ticket, items: await getTicketHistory(ticket.id) })));
        setEntries(
          histories
            .flatMap(({ ticket, items }) => items.map((item) => ({
              id: `${ticket.id}-${item.id}`,
              codigo: ticket.codigo,
              titulo: ticket.titulo,
              fecha: item.fecha,
              usuario: item.usuario ?? "Sistema",
              accion: item.descripcion,
            })))
            .sort((left, right) => new Date(right.fecha).getTime() - new Date(left.fecha).getTime()),
        );
        setPage(1);
      })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el historial tecnico.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);
  useTicketDataRefresh(loadTickets);

  const totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
  const paginatedEntries = useMemo(() => {
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    return entries.slice(start, start + pageSize);
  }, [entries, page, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  if (errorMessage) return <ErrorState message={errorMessage} onRetry={loadTickets} />;

  return (
    <div>
      <PageHeader title="Historial tecnico" description="Consulta la actividad reciente registrada en tus tickets asignados." />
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
              {paginatedEntries.map((entry) => (
                <article key={entry.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{entry.codigo}</Badge>
                    <span className="text-sm font-semibold text-slate-950">{formatDate(entry.fecha)}</span>
                    <span className="text-sm text-slate-500">{entry.usuario}</span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-800">{entry.accion}</p>
                  <p className="text-sm text-slate-500">{entry.titulo}</p>
                </article>
              ))}
            </div>
          )}
        </CardBody>
        {!loading && entries.length > 0 ? (
          <Pagination page={page} totalPages={totalPages} totalItems={entries.length} pageSize={pageSize} onPageChange={setPage} />
        ) : null}
      </Card>
    </div>
  );
}
