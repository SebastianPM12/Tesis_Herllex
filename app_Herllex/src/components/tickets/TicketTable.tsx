import { Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { TicketListItem } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";
import { ActionMenu } from "../common/ActionMenu";
import { Badge } from "../common/Badge";

interface TicketTableProps {
  tickets: TicketListItem[];
  mode: "cliente" | "admin" | "tecnico" | "supervisor";
}

type BadgeTone = "blue" | "green" | "amber" | "rose" | "slate" | "violet" | "cyan";
type CatalogKind = "category" | "priority" | "status";

const toneByKind: Record<CatalogKind, Record<string, BadgeTone>> = {
  category: {
    error: "rose",
    requerimiento: "violet",
    configuracion: "green",
    mejora: "cyan",
  },
  priority: {
    baja: "slate",
    media: "cyan",
    alta: "amber",
    critica: "rose",
  },
  status: {
    pendiente: "amber",
    asignado: "violet",
    en_proceso: "blue",
    resuelto: "green",
    cerrado: "slate",
  },
};

function normalizeCatalogKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

function catalogTone(kind: CatalogKind, value: string | null): BadgeTone {
  if (!value) return "slate";
  return toneByKind[kind][normalizeCatalogKey(value)] ?? "slate";
}

function CatalogBadge({ kind, value, fallback }: { kind: CatalogKind; value: string | null; fallback: string }) {
  const label = value?.trim() || fallback;
  return <Badge tone={catalogTone(kind, value)}>{label}</Badge>;
}

export function TicketTable({ tickets, mode }: TicketTableProps) {
  if (mode === "cliente") return <ClientTicketList tickets={tickets} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] divide-y divide-slate-100 text-left text-sm">
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
          <tr>
            <th className="px-5 py-3 font-semibold">Codigo</th>
            <th className="px-5 py-3 font-semibold">Cliente</th>
            <th className="px-5 py-3 font-semibold">Sistema</th>
            <th className="px-5 py-3 font-semibold">Titulo</th>
            <th className="px-5 py-3 font-semibold">Categoria</th>
            <th className="px-5 py-3 font-semibold">Prioridad</th>
            {mode === "admin" || mode === "supervisor" ? <th className="px-5 py-3 font-semibold">Responsable</th> : null}
            <th className="px-5 py-3 font-semibold">Estado</th>
            <th className="px-5 py-3 font-semibold">Fecha de creación</th>
            <th className="px-5 py-3 text-right font-semibold">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {tickets.map((ticket) => (
            <tr key={ticket.id} className="transition hover:bg-slate-50/80">
              <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-950">
                <span className="block">{ticket.codigo}</span>
                {ticket.esHistorico ? <Badge tone="amber">Pretest</Badge> : null}
              </td>
              <td className="px-5 py-4 text-slate-600">{ticket.cliente}</td>
              <td className="px-5 py-4 text-slate-600">{ticket.sistema}</td>
              <td className="max-w-72 px-5 py-4">
                <p className="truncate font-medium text-slate-900">{ticket.titulo}</p>
              </td>
              <td className="px-5 py-4">
                <CatalogBadge kind="category" value={ticket.categoriaFinal} fallback="Pendiente" />
              </td>
              <td className="px-5 py-4">
                <CatalogBadge kind="priority" value={ticket.prioridadFinal} fallback="Sin definir" />
              </td>
              {mode === "admin" || mode === "supervisor" ? <td className="px-5 py-4 text-slate-600">{ticket.responsable}</td> : null}
              <td className="px-5 py-4">
                <CatalogBadge kind="status" value={ticket.estado} fallback="Pendiente" />
              </td>
              <td className="whitespace-nowrap px-5 py-4 text-slate-500">{formatDate(ticket.fechaCreacion)}</td>
              <td className="px-5 py-4 text-right">
                <TicketViewActions ticket={ticket} mode={mode} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


function ClientTicketList({ tickets }: { tickets: TicketListItem[] }) {
  const technicianLabel = (ticket: TicketListItem) => ticket.tecnico?.trim() || "Pendiente de asignacion";

  return (
    <>
      <div className="hidden overflow-x-auto xl:block">
        <table className="w-full min-w-[880px] divide-y divide-slate-100 text-left text-sm">
          <caption className="sr-only">Mis incidencias y el tecnico asignado a cada una</caption>
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">Codigo</th>
              <th scope="col" className="px-5 py-3 font-semibold">Incidencia</th>
              <th scope="col" className="px-5 py-3 font-semibold">Sistema</th>
              <th scope="col" className="px-5 py-3 font-semibold">Estado</th>
              <th scope="col" className="px-5 py-3 font-semibold">Tecnico asignado</th>
              <th scope="col" className="px-5 py-3 font-semibold">Fecha de creación</th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {tickets.map((ticket) => (
              <tr key={ticket.id} className="transition-colors hover:bg-slate-50/80">
                <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-950">
                  <span className="block">{ticket.codigo}</span>
                  {ticket.esHistorico ? <Badge tone="amber">Pretest</Badge> : null}
                </td>
                <td className="max-w-64 px-5 py-4 font-medium text-slate-900">
                  <span className="block truncate" title={ticket.titulo}>{ticket.titulo}</span>
                </td>
                <td className="max-w-44 px-5 py-4 text-slate-600"><span className="block break-words">{ticket.sistema}</span></td>
                <td className="px-5 py-4"><CatalogBadge kind="status" value={ticket.estado} fallback="Pendiente" /></td>
                <td className="max-w-44 px-5 py-4 text-slate-700"><span className="block break-words">{technicianLabel(ticket)}</span></td>
                <td className="px-5 py-4 text-slate-500">{formatDate(ticket.fechaCreacion)}</td>
                <td className="px-5 py-4 text-right">
                  <TicketViewActions ticket={ticket} mode="cliente" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 p-4 xl:hidden">
        {tickets.map((ticket) => (
          <article key={ticket.id} className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-blue-700">{ticket.codigo}</p>
                {ticket.esHistorico ? <Badge tone="amber">Pretest</Badge> : null}
                <h3 className="mt-1 break-words text-sm font-semibold text-slate-950">{ticket.titulo}</h3>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <CatalogBadge kind="status" value={ticket.estado} fallback="Pendiente" />
                <TicketViewActions ticket={ticket} mode="cliente" />
              </div>
            </div>
            <dl className="mt-4 grid gap-x-4 gap-y-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Sistema</dt>
                <dd className="mt-1 break-words text-slate-700">{ticket.sistema}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Tecnico asignado</dt>
                <dd className="mt-1 break-words font-medium text-slate-800">{technicianLabel(ticket)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Fecha de creación</dt>
                <dd className="mt-1 text-slate-700">{formatDate(ticket.fechaCreacion)}</dd>
              </div>
            </dl>

          </article>
        ))}
      </div>
    </>
  );
}

function TicketViewActions({ ticket, mode }: { ticket: TicketListItem; mode: TicketTableProps["mode"] }) {
  const navigate = useNavigate();

  return (
    <ActionMenu
      label={`Acciones de ${ticket.codigo}`}
      items={[
        {
          label: "Ver detalle",
          icon: <Eye className="h-4 w-4" />,
          onSelect: () => navigate(`/${mode}/tickets/${ticket.id}`),
        },
      ]}
    />
  );
}
