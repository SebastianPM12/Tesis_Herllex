import { ArrowLeft, Bot, Save } from "lucide-react";
import { ChangeEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge, CategoryBadge, PriorityBadge, StatusBadge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { CommentsPanel } from "../../components/tickets/CommentsPanel";
import { TicketTimeline } from "../../components/tickets/TicketTimeline";
import { useAuth } from "../../context/AuthContext";
import {
  categoryOptions,
  getTechnicians,
  getTicketById,
  priorityOptions,
  sendTicketMessage,
  statusOptions,
  updateTicket,
} from "../../services/api";
import type { Ticket, TicketCategory, TicketPriority, TicketStatus } from "../../types/ticket";
import type { User } from "../../types/user";
import { formatDate } from "../../utils/formatters";

interface EditState {
  categoriaFinal: TicketCategory;
  prioridadFinal: TicketPriority;
  responsableId: string;
  responsable: string;
  estado: TicketStatus;
}

export default function AdminTicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const [ticket, setTicket] = useState<Ticket | undefined>();
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [form, setForm] = useState<EditState | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([getTicketById(id), getTechnicians()])
      .then(([ticketResponse, techniciansResponse]) => {
        setTicket(ticketResponse);
        setTechnicians(techniciansResponse);
        if (ticketResponse) {
          setForm({
            categoriaFinal: ticketResponse.categoriaFinal,
            prioridadFinal: ticketResponse.prioridadFinal,
            responsableId: ticketResponse.responsableId,
            responsable: ticketResponse.responsable,
            estado: ticketResponse.estado,
          });
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [id]);

  const handleResponsible = (event: ChangeEvent<HTMLSelectElement>) => {
    const technician = technicians.find((item) => item.id === event.target.value);
    setForm((current) =>
      current
        ? {
            ...current,
            responsableId: technician?.id ?? "",
            responsable: technician?.nombre ?? "Por asignar",
          }
        : current,
    );
  };

  const handleSave = async () => {
    if (!ticket || !form) return;
    try {
      setSaving(true);
      const updated = await updateTicket(ticket.id, form);
      if (updated) {
        setTicket(updated);
        setConfirmOpen(false);
        notify({ type: "success", title: "Cambios guardados", message: "La clasificacion final fue actualizada." });
      }
    } catch (error) {
      notify({ type: "error", title: "No se pudo guardar", message: "Intenta nuevamente." });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-6 h-20" />
        <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (error) return <ErrorState onRetry={() => window.location.reload()} />;
  if (!ticket || !form) return <EmptyState title="Ticket no encontrado" description="No existe informacion para el identificador solicitado." />;

  const handlePublicReply = async (message: string) => {
    const updated = await sendTicketMessage(ticket.id, {
      autor: user?.nombre ?? "Administrador",
      rol: "Tecnico",
      mensaje: message,
    });
    if (updated) {
      setTicket(updated);
      notify({ type: "success", title: "Respuesta enviada", message: "El cliente podra ver esta respuesta." });
    }
  };

  const handleInternalNote = async (message: string) => {
    const updated = await sendTicketMessage(ticket.id, {
      autor: user?.nombre ?? "Administrador",
      rol: "Interno",
      mensaje: message,
      interno: true,
    });
    if (updated) {
      setTicket(updated);
      notify({ type: "success", title: "Nota interna registrada", message: "Quedo disponible para el equipo de soporte." });
    }
  };

  return (
    <div>
      <PageHeader
        title={`${ticket.codigo} - ${ticket.titulo}`}
        description="Revision tecnica, comparacion de clasificacion predicha y ajustes finales."
        action={
          <Link to="/admin/tickets">
            <Button icon={<ArrowLeft className="h-4 w-4" />} type="button" variant="secondary">
              Volver
            </Button>
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Informacion del ticket" />
            <CardBody>
              <div className="grid gap-4 sm:grid-cols-2">
                <Detail label="Cliente" value={ticket.cliente} />
                <Detail label="Sistema" value={ticket.sistema} />
                <Detail label="Modulo" value={ticket.modulo} />
                <Detail label="Fecha de creacion" value={formatDate(ticket.fechaCreacion)} />
                <Detail label="Primera respuesta" value={formatDate(ticket.fechaPrimeraRespuesta)} />
                <Detail label="Resolucion" value={formatDate(ticket.fechaResolucion)} />
                <Detail label="Cierre" value={formatDate(ticket.fechaCierre)} />
              </div>
              <div className="mt-5">
                <p className="text-sm font-medium text-slate-500">Descripcion</p>
                <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">{ticket.descripcion}</p>
              </div>
              {ticket.solucion ? (
                <div className="mt-5">
                  <p className="text-sm font-medium text-slate-500">Solucion registrada</p>
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">{ticket.solucion}</p>
                </div>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-2">
                <StatusBadge status={ticket.estado} />
                <PriorityBadge priority={ticket.prioridadFinal} />
                <CategoryBadge category={ticket.categoriaFinal} />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <CardBody>
              <TicketTimeline status={ticket.estado} />
            </CardBody>
          </Card>

          <CommentsPanel comments={ticket.mensajes.filter((message) => !message.interno)} onSend={handlePublicReply} />
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="CLASIFICACION INTELIGENTE" description="Datos mock generados por la simulacion del futuro modulo IA." />
            <CardBody>
              <div className="flex items-start gap-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-md bg-white text-blue-700">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-blue-950">Prediccion sugerida</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge tone="rose">Categoria predicha: {ticket.categoriaPredicha}</Badge>
                    <Badge tone="amber">Prioridad: {ticket.prioridadSugerida}</Badge>
                    <Badge tone="blue">Area: {ticket.areaSugerida}</Badge>
                    <Badge tone="green">Confianza: {ticket.confianzaClasificacion}%</Badge>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Clasificacion automatica</p>
                  <p className="mt-2 text-lg font-semibold text-slate-950">{ticket.categoriaPredicha}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-sm text-slate-500">Clasificacion validada</p>
                  <p className="mt-2 text-lg font-semibold text-slate-950">{form.categoriaFinal}</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <FormField label="Categoria final">
                  <select
                    className={inputClassName}
                    value={form.categoriaFinal}
                    onChange={(event) => setForm((current) => current ? { ...current, categoriaFinal: event.target.value as TicketCategory } : current)}
                  >
                    {categoryOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Prioridad final">
                  <select
                    className={inputClassName}
                    value={form.prioridadFinal}
                    onChange={(event) => setForm((current) => current ? { ...current, prioridadFinal: event.target.value as TicketPriority } : current)}
                  >
                    {priorityOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Responsable">
                  <select className={inputClassName} value={form.responsableId} onChange={handleResponsible}>
                    <option value="">Por asignar</option>
                    {technicians.map((technician) => (
                      <option key={technician.id} value={technician.id}>
                        {technician.nombre}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Estado">
                  <select
                    className={inputClassName}
                    value={form.estado}
                    onChange={(event) => setForm((current) => current ? { ...current, estado: event.target.value as TicketStatus } : current)}
                  >
                    {statusOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <div className="mt-5 flex justify-end">
                <Button icon={<Save className="h-4 w-4" />} type="button" onClick={() => setConfirmOpen(true)}>
                  Guardar cambios
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Historial de cambios" />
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

          <CommentsPanel comments={ticket.mensajes.filter((message) => message.interno)} internal onSend={handleInternalNote} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Guardar cambios"
        message="Se actualizara la clasificacion final del ticket y quedara registrada en el historial mock."
        confirmText="Guardar"
        loading={saving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleSave}
      />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 font-semibold text-slate-950">{value}</p>
    </div>
  );
}
