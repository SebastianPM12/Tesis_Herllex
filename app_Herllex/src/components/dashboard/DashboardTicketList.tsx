import { Link } from "react-router-dom";
import type { UserRole } from "../../types/user";
import type { TicketListItem, TicketPriority, TicketStatus } from "../../types/ticket";
import { PriorityBadge, StatusBadge } from "../common/Badge";
import { Card, CardBody, CardHeader } from "../common/Card";

export function DashboardTicketList({
  title,
  description,
  tickets,
  role,
}: {
  title: string;
  description?: string;
  tickets: TicketListItem[];
  role: UserRole;
}) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="p-0">
        {tickets.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No hay tickets para mostrar.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {tickets.map((ticket) => (
              <Link key={ticket.id} to={`/${role}/tickets/${ticket.id}`} className="block px-5 py-3.5 transition hover:bg-slate-50">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-950">{ticket.codigo}</span>
                      <StatusBadge status={ticket.estado as TicketStatus} />
                    </div>
                    <p className="mt-1.5 truncate text-sm font-medium text-slate-800">{ticket.titulo}</p>
                    <p className="truncate text-xs text-slate-500">{ticket.cliente} - {ticket.sistema}</p>
                  </div>
                  {ticket.prioridadFinal ? <PriorityBadge priority={ticket.prioridadFinal as TicketPriority} /> : <span className="text-xs text-slate-500">Sin definir</span>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
