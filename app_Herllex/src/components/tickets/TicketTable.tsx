import { Eye } from "lucide-react";
import { Link } from "react-router-dom";
import type { Ticket } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";
import { CategoryBadge, PriorityBadge, StatusBadge } from "../common/Badge";
import { Button } from "../common/Button";
import { Tooltip } from "../common/Tooltip";

interface TicketTableProps {
  tickets: Ticket[];
  mode: "cliente" | "admin" | "tecnico";
}

export function TicketTable({ tickets, mode }: TicketTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[980px] divide-y divide-slate-100 text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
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
            <th className="px-5 py-3 text-right font-semibold">Accion</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {tickets.map((ticket) => (
            <tr key={ticket.id} className="hover:bg-slate-50">
              <td className="px-5 py-4 font-semibold text-slate-950">{ticket.codigo}</td>
              {mode !== "cliente" ? <td className="px-5 py-4 text-slate-600">{ticket.cliente}</td> : null}
              <td className="px-5 py-4 text-slate-600">{ticket.sistema}</td>
              <td className="max-w-64 px-5 py-4">
                <p className="truncate font-medium text-slate-900">{ticket.titulo}</p>
                <p className="truncate text-xs text-slate-500">{ticket.modulo}</p>
              </td>
              <td className="px-5 py-4">
                <CategoryBadge category={ticket.categoriaFinal} />
              </td>
              <td className="px-5 py-4">
                <PriorityBadge priority={ticket.prioridadFinal} />
              </td>
              {mode === "admin" ? <td className="px-5 py-4 text-slate-600">{ticket.responsable}</td> : null}
              <td className="px-5 py-4">
                <StatusBadge status={ticket.estado} />
              </td>
              <td className="px-5 py-4 text-slate-500">{formatDate(ticket.fechaCreacion)}</td>
              <td className="px-5 py-4 text-right">
                <Tooltip label="Ver detalle">
                  <Link to={`/${mode}/tickets/${ticket.id}`}>
                    <Button aria-label="Ver detalle" icon={<Eye className="h-4 w-4" />} size="icon" type="button" variant="secondary" />
                  </Link>
                </Tooltip>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
