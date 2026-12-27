import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { ClientTicketClosurePanel } from "../../components/tickets/ClientTicketClosurePanel";
import { TicketActionsPanel } from "../../components/tickets/TicketActionsPanel";
import { TicketHistoryPanel } from "../../components/tickets/TicketHistoryPanel";
import { TicketMlReviewDrawer } from "../../components/tickets/TicketMlReviewDrawer";
import { TicketReadOnlyDetail } from "../../components/tickets/TicketReadOnlyDetail";
import { useAuth } from "../../context/AuthContext";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import { getApiErrorMessage, getTicketById } from "../../services/api";
import type { TicketDetail } from "../../types/ticket";

export default function AdminTicketDetail({ mode = "admin" }: { mode?: "admin" | "supervisor" }) {
  const { user } = useAuth();
  const { id } = useParams();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewVersion, setReviewVersion] = useState(0);
  const closeReview = useCallback(() => setReviewOpen(false), []);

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
        title={ticket ? `${ticket.codigo} - ${ticket.titulo}` : "Detalle de ticket"}
        description="Consulta los datos del caso, gestiona su atencion y revisa su trazabilidad."
        action={
          <Link to={`/${mode}/tickets`}>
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
            actionPanel={ticket.esHistorico ? undefined : <div className="space-y-6">
              <TicketActionsPanel ticket={ticket} role={mode} onTicketUpdate={(updated) => setTicket(updated)} />
              {mode === "admin" && user?.id === ticket.usuarioCreadorId ? (
                <ClientTicketClosurePanel ticket={ticket} onTicketUpdate={setTicket} />
              ) : null}
            </div>}
            onReviewMl={!ticket.esHistorico && mode === "supervisor" && Boolean(ticket.categoriaPredichaId || ticket.prioridadSugeridaId || ticket.tecnicoSugeridoId)
              ? () => setReviewOpen(true) : undefined}
          />
          <div className="mt-6">
            <TicketHistoryPanel ticketId={ticket.id} refreshKey={`${ticket.fechaUltimaActualizacion}-${reviewVersion}`} />
          </div>
          {reviewOpen && mode === "supervisor" ? (
            <TicketMlReviewDrawer
              ticket={ticket}
              onClose={closeReview}
              onTicketUpdate={setTicket}
              onReviewSaved={() => setReviewVersion((version) => version + 1)}
            />
          ) : null}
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
