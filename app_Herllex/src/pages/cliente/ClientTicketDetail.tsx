import { ArrowLeft, Ticket as TicketIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ClientTicketClosurePanel } from "../../components/tickets/ClientTicketClosurePanel";
import { TicketHistoryPanel } from "../../components/tickets/TicketHistoryPanel";
import { TicketReadOnlyDetail } from "../../components/tickets/TicketReadOnlyDetail";
import { useAuth } from "../../context/AuthContext";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import { getApiErrorMessage, getTicketById } from "../../services/api";
import type { TicketDetail } from "../../types/ticket";

function ticketStatusTone(status: string): "amber" | "violet" | "blue" | "green" | "slate" {
  switch (status.trim().toLowerCase().replace(/\s+/g, "_")) {
    case "pendiente": return "amber";
    case "asignado": return "violet";
    case "en_proceso": return "blue";
    case "resuelto": return "green";
    default: return "slate";
  }
}

export default function ClientTicketDetail() {
  const { user } = useAuth();
  const { id } = useParams();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadTicket = useCallback(() => {
    if (!id) {
      setErrorMessage("Ticket no especificado.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    getTicketById(id)
      .then((response) => setTicket(response ?? null))
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el ticket.")))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);
  useTicketDataRefresh(loadTicket, undefined, false);

  return (
    <div>
      <PageHeader
        title={ticket?.titulo ?? "Detalle de ticket"}
        description={ticket ? undefined : "Consulta el avance de tu incidencia."}
        icon={TicketIcon}
        tone="blue"
        eyebrow={ticket ? (
          <>
            <span className="text-xs font-semibold tracking-wide text-blue-700">{ticket.codigo}</span>
            <Badge tone={ticketStatusTone(ticket.estado)}>{ticket.estado}</Badge>
          </>
        ) : undefined}
        action={
          <Link to="/cliente/tickets">
            <Button icon={<ArrowLeft className="h-4 w-4" />} type="button" variant="secondary">
              Volver
            </Button>
          </Link>
        }
      />
      {errorMessage ? (
        <ErrorState message={errorMessage} onRetry={loadTicket} />
      ) : loading ? (
        <TicketDetailSkeleton />
      ) : ticket ? (
        <>
          <TicketReadOnlyDetail
            ticket={ticket}
            showClient={false}
            showInternalDetails={false}
            showSolution={["resuelto", "cerrado"].includes(ticket.estado.trim().toLowerCase()) || Boolean(ticket.solucion?.trim())}
            actionPanel={!ticket.esHistorico && user?.id === ticket.usuarioCreadorId ?
              <ClientTicketClosurePanel ticket={ticket} onTicketUpdate={setTicket} />
            : undefined}
          />
          <div className="mt-6">
            <TicketHistoryPanel ticketId={ticket.id} refreshKey={ticket.fechaUltimaActualizacion} />
          </div>
        </>
      ) : (
        <EmptyState title="Ticket no encontrado" description="No existe una incidencia con ese identificador." />
      )}
    </div>
  );
}

function TicketDetailSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.9fr)]">
      <Skeleton className="h-[520px]" />
      <Skeleton className="h-[420px]" />
    </div>
  );
}
