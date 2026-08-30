import { AlertTriangle, FilePlus2, RefreshCw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { TableSkeleton } from "../../components/common/Skeleton";
import { Tooltip } from "../../components/common/Tooltip";
import { TicketTable } from "../../components/tickets/TicketTable";
import { useAuth } from "../../context/AuthContext";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { getTickets } from "../../services/api";
import type { Ticket, TicketPriority, TicketStatus } from "../../types/ticket";
import { systems, ticketPriorities, ticketStatuses } from "../../utils/catalogs";

const pageSize = 6;

export default function ClientTickets() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<TicketStatus | "">("");
  const [priority, setPriority] = useState<TicketPriority | "">("");
  const [system, setSystem] = useState("");
  const [page, setPage] = useState(1);

  const loadTickets = () => {
    setLoading(true);
    setError(false);
    const clientId = user?.clientId ?? "cli-01";
    getTickets()
      .then((response) => setTickets(response.filter((ticket) => ticket.clienteId === clientId)))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTickets();
  }, [user?.clientId]);

  useEffect(() => {
    setPage(1);
  }, [query, status, priority, system]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tickets.filter((ticket) => {
      const matchesQuery =
        !normalized ||
        [ticket.codigo, ticket.titulo, ticket.sistema, ticket.modulo, ticket.categoriaFinal]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      return (
        matchesQuery &&
        (!status || ticket.estado === status) &&
        (!priority || ticket.prioridadFinal === priority) &&
        (!system || ticket.sistema === system)
      );
    });
  }, [tickets, query, status, priority, system]);

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      <PageHeader
        title="Mis tickets"
        description="Consulta, filtra y revisa el avance de tus incidencias registradas."
        action={
          <Link to="/cliente/tickets/nuevo">
            <Button icon={<FilePlus2 className="h-4 w-4" />} type="button">
              Nuevo ticket
            </Button>
          </Link>
        }
      />
      <Card>
        <CardHeader
          title="Listado de incidencias"
          action={
            <>
              <Tooltip label="Recargar">
                <Button icon={<RefreshCw className="h-4 w-4" />} size="icon" variant="secondary" type="button" onClick={loadTickets} />
              </Tooltip>
              <Tooltip label="Simular error">
                <Button icon={<AlertTriangle className="h-4 w-4" />} size="icon" variant="secondary" type="button" onClick={() => setError(true)} />
              </Tooltip>
            </>
          }
        />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_0.8fr_0.8fr_0.9fr]">
            <FormField label="Buscar">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className={`${inputClassName} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Codigo o titulo" />
              </div>
            </FormField>
            <FormField label="Estado">
              <select className={inputClassName} value={status} onChange={(event) => setStatus(event.target.value as TicketStatus | "")}>
                <option value="">Todos</option>
                {ticketStatuses.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Prioridad">
              <select className={inputClassName} value={priority} onChange={(event) => setPriority(event.target.value as TicketPriority | "")}>
                <option value="">Todas</option>
                {ticketPriorities.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Sistema">
              <select className={inputClassName} value={system} onChange={(event) => setSystem(event.target.value)}>
                <option value="">Todos</option>
                {systems.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </CardBody>
        {error ? (
          <div className="p-5 pt-0">
            <ErrorState onRetry={loadTickets} />
          </div>
        ) : loading ? (
          <TableSkeleton rows={5} columns={8} />
        ) : paginated.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="Sin tickets encontrados" description="Ajusta los filtros para ver mas resultados." onAction={() => {
              setQuery("");
              setStatus("");
              setPriority("");
              setSystem("");
            }} actionLabel="Limpiar filtros" />
          </div>
        ) : (
          <>
            <TicketTable tickets={paginated} mode="cliente" />
            <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
