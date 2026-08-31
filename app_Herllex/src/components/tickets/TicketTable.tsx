import { Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { TicketListItem } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";
import { ActionMenu } from "../common/ActionMenu";
import { Badge } from "../common/Badge";

interface TicketTableProps {
  tickets: TicketListItem[];
  mode: "cliente" | "admin" | "tecnico";
}

type BadgeTone = "blue" | "green" | "amber" | "rose" | "slate" | "violet" | "cyan";
type CatalogKind = "category" | "priority" | "status";

const toneByKind: Record<CatalogKind, Record<string, BadgeTone>> = {
  category: {
    error: "rose",
    consulta: "blue",
    requerimiento: "violet",
    configuracion: "green",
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
  const navigate = useNavigate();

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] divide-y divide-slate-100 text-left text-sm">
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
          <tr>
            <th className="px-5 py-3 font-semibold">Codigo</th>
            {mode !== "cliente" ? <th className="px-5 py-3 font-semibold">Cliente</th> : null}
            <th className="px-5 py-3 font-semibold">Sistema</th>
            <th className="px-5 py-3 font-semibold">Titulo</th>
            <th className="px-5 py-3 font-semibold">Categoria</th>
            <th className="px-5 py-3 font-semibold">Prioridad</th>
            {mode === "admin" ? <th className="px-5 py-3 font-semibold">Responsable</th> : null}
            <th className="px-5 py-3 font-semibold">Estado</th>
            <th className="px-5 py-3 font-semibold">Fecha</th>
            <th className="px-5 py-3 text-right font-semibold">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {tickets.map((ticket) => (
            <tr key={ticket.id} className="transition hover:bg-slate-50/80">
              <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-950">{ticket.codigo}</td>
              {mode !== "cliente" ? <td className="px-5 py-4 text-slate-600">{ticket.cliente}</td> : null}
              <td className="px-5 py-4 text-slate-600">{ticket.sistema}</td>
              <td className="max-w-72 px-5 py-4">
                <p className="truncate font-medium text-slate-900">{ticket.titulo}</p>
                <p className="truncate text-xs text-slate-500">{ticket.modulo ?? "Sin modulo"}</p>
              </td>
              <td className="px-5 py-4">
                <CatalogBadge kind="category" value={ticket.categoriaFinal} fallback="Pendiente" />
              </td>
              <td className="px-5 py-4">
                <CatalogBadge kind="priority" value={ticket.prioridadFinal} fallback="Sin definir" />
              </td>
              {mode === "admin" ? <td className="px-5 py-4 text-slate-600">{ticket.responsable}</td> : null}
              <td className="px-5 py-4">
                <CatalogBadge kind="status" value={ticket.estado} fallback="Pendiente" />
              </td>
              <td className="whitespace-nowrap px-5 py-4 text-slate-500">{formatDate(ticket.fechaCreacion)}</td>
              <td className="px-5 py-4 text-right">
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
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}