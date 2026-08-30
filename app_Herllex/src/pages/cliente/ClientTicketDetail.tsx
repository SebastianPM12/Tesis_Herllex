import { ArrowLeft, CalendarClock, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge, CategoryBadge, PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { CommentsPanel } from "../../components/tickets/CommentsPanel";
import { TicketTimeline } from "../../components/tickets/TicketTimeline";
import { useAuth } from "../../context/AuthContext";
import { getTicketById, sendTicketMessage } from "../../services/api";
import type { Ticket } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";

export default function ClientTicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const [ticket, setTicket] = useState<Ticket | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!id) return;
    getTicketById(id)
      .then((response) => setTicket(response))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-6 h-20" />
        <div className="grid gap-6 xl:grid-cols-[1fr_0.8fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (error) return <ErrorState onRetry={() => window.location.reload()} />;
  if (!ticket) return <EmptyState title="Ticket no encontrado" description="No existe informacion para el identificador solicitado." />;
  if (ticket.clienteId !== (user?.clientId ?? "cli-01")) {
    return <EmptyState title="Ticket no disponible" description="Este ticket no pertenece a tu cuenta de cliente." />;
  }

  const handleSendComment = async (message: string) => {
    const updated = await sendTicketMessage(ticket.id, {
      autor: user?.nombre ?? "Cliente",
      rol: "Cliente",
      mensaje: message,
    });
    if (updated) {
      setTicket(updated);
      notify({ type: "success", title: "Respuesta enviada", message: "Tu comentario quedo registrado en el ticket." });
    }
  };

  return (
    <div>
      <PageHeader
        title={ticket.codigo}
        description={ticket.titulo}
        action={
          <Link to="/cliente/tickets">
            <Button icon={<ArrowLeft className="h-4 w-4" />} type="button" variant="secondary">
              Volver
            </Button>
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Informacion del ticket" />
            <CardBody>
              <div className="grid gap-4 sm:grid-cols-2">
                <Detail label="Titulo" value={ticket.titulo} />
                <Detail label="Sistema" value={ticket.sistema} />
                <Detail label="Modulo" value={ticket.modulo} />
                <Detail label="Responsable" value={ticket.responsable} icon={<UserRound className="h-4 w-4" />} />
                <Detail label="Fecha de creacion" value={formatDate(ticket.fechaCreacion)} icon={<CalendarClock className="h-4 w-4" />} />
                <Detail label="Ultima actualizacion" value={formatDate(ticket.fechaUltimaActualizacion)} />
              </div>
              <div className="mt-5">
                <p className="text-sm font-medium text-slate-500">Descripcion</p>
                <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">{ticket.descripcion}</p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <StatusBadge status={ticket.estado} />
                <PriorityBadge priority={ticket.prioridadFinal} />
                <CategoryBadge category={ticket.categoriaFinal} />
                <Badge tone="blue">{ticket.areaSugerida}</Badge>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <CardBody>
              <TicketTimeline status={ticket.estado} />
            </CardBody>
          </Card>

          <CommentsPanel comments={ticket.mensajes.filter((message) => !message.interno)} onSend={handleSendComment} />
        </div>

        <Card>
          <CardHeader title="Historial de actividad" description="Secuencia de eventos registrados para la incidencia." />
          <CardBody>
            <div className="space-y-4">
              {ticket.historial.map((item) => (
                <div key={item.id} className="flex gap-3">
                  <div className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-600" />
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{item.fecha} {item.hora}</p>
                    <p className="text-sm text-slate-600">{item.usuario} - {item.accion}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Detail({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 font-semibold text-slate-950">{value}</p>
    </div>
  );
}
