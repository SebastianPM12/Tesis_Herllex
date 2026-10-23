import { Plus, RefreshCw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { SearchableSelect, type SearchableSelectOption } from "../../components/common/SearchableSelect";
import { TableSkeleton } from "../../components/common/Skeleton";
import { Tooltip } from "../../components/common/Tooltip";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { TicketTable } from "../../components/tickets/TicketTable";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import { getApiErrorMessage, getTechnicians, getTicketList } from "../../services/api";
import type { TicketListItem } from "../../types/ticket";
import type { User } from "../../types/user";
import { ticketCategories, ticketPriorities, ticketStatuses } from "../../utils/catalogs";

const pageSize = 10;

type FilterOption = string | SearchableSelectOption;

export default function AdminTickets({ mode = "admin" }: { mode?: "admin" | "supervisor" }) {
  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [techniciansLoading, setTechniciansLoading] = useState(true);
  const [techniciansError, setTechniciansError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [client, setClient] = useState("");
  const [system, setSystem] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [responsible, setResponsible] = useState("");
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
      tecnico: responsible || undefined,
    })
      .then((response) => {
        setTickets(response.items);
        setTotalItems(response.total);
        setTotalPages(response.pages || 1);
      })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar la bandeja de tickets.")))
      .finally(() => setLoading(false));
  }, [category, client, page, priority, query, responsible, status, system]);

  const loadTechnicians = useCallback(() => {
    setTechniciansLoading(true);
    setTechniciansError(null);
    getTechnicians()
      .then(setTechnicians)
      .catch((error) => {
        setTechnicians([]);
        setTechniciansError(getApiErrorMessage(error, "No se pudieron cargar los tecnicos."));
      })
      .finally(() => setTechniciansLoading(false));
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);
  useTicketDataRefresh(loadTickets);

  useEffect(() => {
    loadTechnicians();
  }, [loadTechnicians]);

  const clients = useMemo(() => uniqueOptions(tickets.map((ticket) => ticket.cliente), client), [tickets, client]);
  const systems = useMemo(() => uniqueOptions(tickets.map((ticket) => ticket.sistema), system), [tickets, system]);
  const responsibles = useMemo(() => {
    const options = new Map<string, SearchableSelectOption>();

    technicians.forEach((technician) => {
      options.set(technician.id, {
        value: technician.id,
        label: technician.nombre,
      });
    });

    tickets.forEach((ticket) => {
      if (!ticket.tecnicoAsignadoId || !ticket.tecnico) return;
      if (!options.has(ticket.tecnicoAsignadoId)) {
        options.set(ticket.tecnicoAsignadoId, {
          value: ticket.tecnicoAsignadoId,
          label: ticket.tecnico,
        });
      }
    });

    if (responsible && !options.has(responsible)) {
      options.set(responsible, { value: responsible, label: `Tecnico ID ${responsible}` });
    }

    return Array.from(options.values()).sort((left, right) => left.label.localeCompare(right.label, "es"));
  }, [responsible, technicians, tickets]);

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
    setResponsible("");
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title={mode === "supervisor" ? "Supervision de tickets" : "Bandeja de tickets"}
        description="Filtra, prioriza y abre incidencias reales segun cliente, sistema, estado y responsable."
        action={mode === "admin" ? <Link to="/admin/tickets/nuevo"><Button icon={<Plus className="h-4 w-4" />} type="button">Nuevo ticket</Button></Link> : undefined}
      />
      <Card>
        <CardHeader
          title="Bandeja de tickets"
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
            <Filter
              label="Responsable"
              value={responsible}
              onChange={updateFilter(setResponsible)}
              options={responsibles}
              disabled={techniciansLoading}
              emptyMessage={techniciansError ?? "Sin tecnicos encontrados"}
            />
          </div>
        </CardBody>
        {errorMessage ? (
          <div className="p-5 pt-0">
            <ErrorState message={errorMessage} onRetry={loadTickets} />
          </div>
        ) : loading ? (
          <TableSkeleton rows={6} columns={10} />
        ) : tickets.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="No hay tickets con esos criterios" description="Limpia filtros o ajusta la busqueda." actionLabel="Limpiar filtros" onAction={clearFilters} />
          </div>
        ) : (
          <>
            <TicketTable tickets={tickets} mode={mode} />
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

function normalizeOptions(options: FilterOption[]) {
  return options.map((option) => (typeof option === "string" ? { value: option, label: option } : option));
}

function Filter({
  label,
  value,
  options,
  onChange,
  disabled = false,
  emptyMessage = "Sin resultados",
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  emptyMessage?: string;
}) {
  return (
    <FormField label={label}>
      <SearchableSelect
        value={value}
        options={[{ value: "", label: "Todos" }, ...normalizeOptions(options)]}
        placeholder={disabled ? "Cargando..." : "Todos"}
        searchPlaceholder={`Buscar ${label.toLowerCase()}...`}
        emptyMessage={emptyMessage}
        disabled={disabled}
        onChange={onChange}
      />
    </FormField>
  );
}
