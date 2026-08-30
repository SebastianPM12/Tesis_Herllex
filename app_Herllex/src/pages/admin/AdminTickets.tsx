import { AlertTriangle, ArrowDownUp, RefreshCw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { TableSkeleton } from "../../components/common/Skeleton";
import { Tooltip } from "../../components/common/Tooltip";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { TicketTable } from "../../components/tickets/TicketTable";
import { getTickets } from "../../services/api";
import type { Ticket, TicketCategory, TicketPriority, TicketStatus } from "../../types/ticket";
import { ticketCategories, ticketPriorities, ticketStatuses } from "../../utils/catalogs";
import { priorityWeight } from "../../utils/formatters";

const pageSize = 7;

type SortKey = "fecha" | "prioridad" | "codigo";

export default function AdminTickets() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [client, setClient] = useState("");
  const [system, setSystem] = useState("");
  const [category, setCategory] = useState<TicketCategory | "">("");
  const [priority, setPriority] = useState<TicketPriority | "">("");
  const [status, setStatus] = useState<TicketStatus | "">("");
  const [responsible, setResponsible] = useState("");
  const [sort, setSort] = useState<SortKey>("fecha");
  const [page, setPage] = useState(1);

  const loadTickets = () => {
    setLoading(true);
    setError(false);
    getTickets()
      .then(setTickets)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTickets();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [query, client, system, category, priority, status, responsible, sort]);

  const clients = useMemo(() => Array.from(new Set(tickets.map((ticket) => ticket.cliente))), [tickets]);
  const systems = useMemo(() => Array.from(new Set(tickets.map((ticket) => ticket.sistema))), [tickets]);
  const responsibles = useMemo(() => Array.from(new Set(tickets.map((ticket) => ticket.responsable))), [tickets]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const result = tickets.filter((ticket) => {
      const matchesQuery =
        !normalized ||
        [ticket.codigo, ticket.cliente, ticket.titulo, ticket.sistema, ticket.modulo]
          .join(" ")
          .toLowerCase()
          .includes(normalized);

      return (
        matchesQuery &&
        (!client || ticket.cliente === client) &&
        (!system || ticket.sistema === system) &&
        (!category || ticket.categoriaFinal === category) &&
        (!priority || ticket.prioridadFinal === priority) &&
        (!status || ticket.estado === status) &&
        (!responsible || ticket.responsable === responsible)
      );
    });

    return [...result].sort((a, b) => {
      if (sort === "prioridad") return priorityWeight[b.prioridadFinal] - priorityWeight[a.prioridadFinal];
      if (sort === "codigo") return a.codigo.localeCompare(b.codigo);
      return new Date(b.fechaCreacion.replace(" ", "T")).getTime() - new Date(a.fechaCreacion.replace(" ", "T")).getTime();
    });
  }, [tickets, query, client, system, category, priority, status, responsible, sort]);

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const clearFilters = () => {
    setQuery("");
    setClient("");
    setSystem("");
    setCategory("");
    setPriority("");
    setStatus("");
    setResponsible("");
  };

  return (
    <div>
      <PageHeader title="Gestion de tickets" description="Filtra, ordena y abre cada incidencia para modificar clasificacion, prioridad, responsable o estado." />
      <Card>
        <CardHeader
          title="Bandeja de tickets"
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
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <FormField label="Buscar">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className={`${inputClassName} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Codigo, cliente o titulo" />
              </div>
            </FormField>
            <Filter label="Cliente" value={client} onChange={setClient} options={clients} />
            <Filter label="Sistema" value={system} onChange={setSystem} options={systems} />
            <Filter label="Categoria" value={category} onChange={(value) => setCategory(value as TicketCategory | "")} options={ticketCategories} />
            <Filter label="Prioridad" value={priority} onChange={(value) => setPriority(value as TicketPriority | "")} options={ticketPriorities} />
            <Filter label="Estado" value={status} onChange={(value) => setStatus(value as TicketStatus | "")} options={ticketStatuses} />
            <Filter label="Responsable" value={responsible} onChange={setResponsible} options={responsibles} />
            <FormField label="Ordenar">
              <div className="relative">
                <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select className={`${inputClassName} pl-9`} value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                  <option value="fecha">Fecha reciente</option>
                  <option value="prioridad">Prioridad</option>
                  <option value="codigo">Codigo</option>
                </select>
              </div>
            </FormField>
          </div>
        </CardBody>
        {error ? (
          <div className="p-5 pt-0">
            <ErrorState onRetry={loadTickets} />
          </div>
        ) : loading ? (
          <TableSkeleton rows={6} columns={10} />
        ) : paginated.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="No hay tickets con esos criterios" description="Limpia filtros o ajusta la busqueda." actionLabel="Limpiar filtros" onAction={clearFilters} />
          </div>
        ) : (
          <>
            <TicketTable tickets={paginated} mode="admin" />
            <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function Filter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label}>
      <select className={inputClassName} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Todos</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </FormField>
  );
}

