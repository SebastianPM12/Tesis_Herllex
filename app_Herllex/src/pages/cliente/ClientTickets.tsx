import { FilePlus2, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { ticketPriorities, ticketStatuses } from "../../utils/catalogs";

const pageSize = 10;

export default function ClientTickets() {
  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [system, setSystem] = useState("");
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
      estado: status || undefined,
      prioridad: priority || undefined,
      sistema: system || undefined,
    })
      .then((response) => {
        setTickets(response.items);
        setTotalItems(response.total);
        setTotalPages(response.pages || 1);
      })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudieron cargar tus tickets.")))
      .finally(() => setLoading(false));
  }, [page, priority, query, status, system]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);
  useTicketDataRefresh(loadTickets);

  const systems = useMemo(() => uniqueOptions(tickets.map((ticket) => ticket.sistema), system), [tickets, system]);

  const updateFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setQuery("");
    setStatus("");
    setPriority("");
    setSystem("");
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Mis incidencias"
        description="Busca y revisa el avance de los tickets que registraste."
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
            <Tooltip label="Recargar">
              <Button icon={<RefreshCw className="h-4 w-4" />} size="icon" variant="secondary" type="button" onClick={loadTickets} />
            </Tooltip>
          }
        />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_0.8fr_0.8fr_0.9fr]">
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
            <Filter label="Estado" value={status} onChange={updateFilter(setStatus)} options={ticketStatuses} allLabel="Todos" />
            <Filter label="Prioridad" value={priority} onChange={updateFilter(setPriority)} options={ticketPriorities} allLabel="Todas" />
            <Filter label="Sistema" value={system} onChange={updateFilter(setSystem)} options={systems} allLabel="Todos" />
          </div>
        </CardBody>
        {errorMessage ? (
          <div className="p-5 pt-0">
            <ErrorState message={errorMessage} onRetry={loadTickets} />
          </div>
        ) : loading ? (
          <TableSkeleton rows={5} columns={8} />
        ) : tickets.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="Sin tickets encontrados" description="Ajusta los filtros para ver mas resultados." onAction={clearFilters} actionLabel="Limpiar filtros" />
          </div>
        ) : (
          <>
            <TicketTable tickets={tickets} mode="cliente" />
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
  allLabel,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  allLabel: string;
}) {
  return (
    <FormField label={label}>
      <SearchableSelect
        value={value}
        options={[{ value: "", label: allLabel }, ...options.map((option) => ({ value: option, label: option }))]}
        placeholder={allLabel}
        searchPlaceholder={`Buscar ${label.toLowerCase()}...`}
        emptyMessage="Sin resultados"
        onChange={onChange}
      />
    </FormField>
  );
}
