import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { TicketActionsPanel } from "../../components/tickets/TicketActionsPanel";
import { TicketConversationPanel } from "../../components/tickets/TicketConversationPanel";
import { TicketHistoryPanel } from "../../components/tickets/TicketHistoryPanel";
import { TicketReadOnlyDetail } from "../../components/tickets/TicketReadOnlyDetail";
import { getApiErrorMessage, getTicketById } from "../../services/api";
import type { TicketDetail } from "../../types/ticket";

export default function TechnicianTicketDetail() {
  const { id } = useParams();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshTicket = useCallback(async () => {
    if (!id) return;
    const response = await getTicketById(id);
    setTicket(response ?? null);
  }, [id]);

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

  return (
    <div>
      <PageHeader
        title={ticket ? `${ticket.codigo} - ${ticket.titulo}` : "Detalle de ticket"}
        description="Atiende el caso asignado, registra avances y revisa la trazabilidad disponible."
        action={
          <Link to="/tecnico/tickets">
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
            actionPanel={<TicketActionsPanel ticket={ticket} role="tecnico" onTicketUpdate={(updated) => setTicket(updated)} />}
          />
          <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
            <TicketConversationPanel ticketId={ticket.id} allowInternal readOnly={ticket.estado.trim().toLowerCase() === "cerrado"} onMessageCreated={refreshTicket} />
            <TicketHistoryPanel ticketId={ticket.id} />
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