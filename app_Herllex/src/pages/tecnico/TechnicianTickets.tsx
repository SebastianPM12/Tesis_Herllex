import { RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { SearchableSelect } from "../../components/common/SearchableSelect";
import { Pagination } from "../../components/common/Pagination";
import { TableSkeleton } from "../../components/common/Skeleton";
import { Tooltip } from "../../components/common/Tooltip";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { TicketTable } from "../../components/tickets/TicketTable";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import { getApiErrorMessage, getTicketList } from "../../services/api";
import type { TicketListItem } from "../../types/ticket";
import { ticketCategories, ticketPriorities, ticketStatuses } from "../../utils/catalogs";

const pageSize = 10;

export default function TechnicianTickets() {
  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [client, setClient] = useState("");
  const [system, setSystem] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const loadTickets = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);

    getTicketList({
      page,
      pageSize,
      texto: query.trim() || undefined,
      cliente: client || undefined,
      sistema: system || undefined,
      categoria: category || undefined,
      prioridad: priority || undefined,
      estado: status || undefined,
    })
      .then((response) => {
        setTickets(response.items);
        setTotalItems(response.total);
        setTotalPages(response.pages || 1);
      })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar tu bandeja tecnica.")))
      .finally(() => setLoading(false));
  }, [category, client, page, priority, query, status, system]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);
  useTicketDataRefresh(loadTickets);

  const clients = useMemo(() => uniqueOptions(tickets.map((ticket) => ticket.cliente), client), [tickets, client]);
  const systems = useMemo(() => uniqueOptions(tickets.map((ticket) => ticket.sistema), system), [tickets, system]);

  const updateFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setQuery("");
    setClient("");
    setSystem("");
    setCategory("");
    setPriority("");
    setStatus("");
    setPage(1);
  };

  return (
    <div>
      <PageHeader title="Mis tickets asignados" description="Filtra tu bandeja de trabajo y atiende incidencias bajo tu responsabilidad." />
      <Card>
        <CardHeader
          title="Mi bandeja tecnica"
          action={
            <Tooltip label="Recargar">
              <Button icon={<RefreshCw className="h-4 w-4" />} size="icon" variant="secondary" type="button" onClick={loadTickets} />
            </Tooltip>
          }
        />
        <CardBody>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <FormField label="Buscar">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className={`${inputClassName} pl-9`}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Codigo, titulo o descripcion"
                />
              </div>
            </FormField>
            <Filter label="Cliente" value={client} onChange={updateFilter(setClient)} options={clients} />
            <Filter label="Sistema" value={system} onChange={updateFilter(setSystem)} options={systems} />
            <Filter label="Categoria" value={category} onChange={updateFilter(setCategory)} options={ticketCategories} />
            <Filter label="Prioridad" value={priority} onChange={updateFilter(setPriority)} options={ticketPriorities} />
            <Filter label="Estado" value={status} onChange={updateFilter(setStatus)} options={ticketStatuses} />
          </div>
        </CardBody>
        {errorMessage ? (
          <div className="p-5 pt-0">
            <ErrorState message={errorMessage} onRetry={loadTickets} />
          </div>
        ) : loading ? (
          <TableSkeleton rows={6} columns={9} />
        ) : tickets.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="No hay tickets asignados" description="Ajusta filtros o revisa la bandeja mas tarde." actionLabel="Limpiar filtros" onAction={clearFilters} />
          </div>
        ) : (
          <>
            <TicketTable tickets={tickets} mode="tecnico" />
            <Pagination page={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function uniqueOptions(values: Array<string | null | undefined>, selected: string) {
  const options = Array.from(new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))).sort();
  return selected && !options.includes(selected) ? [selected, ...options] : options;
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
      <SearchableSelect
        value={value}
        options={[{ value: "", label: "Todos" }, ...options.map((option) => ({ value: option, label: option }))]}
        placeholder="Todos"
        searchPlaceholder={`Buscar ${label.toLowerCase()}...`}
        emptyMessage="Sin resultados"
        onChange={onChange}
      />
    </FormField>
  );
}
