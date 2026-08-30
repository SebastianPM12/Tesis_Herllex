import { ArrowLeft, Bot, CheckCircle2, FileText, PlayCircle, Save } from "lucide-react";
import { useEffect, useState } from "react";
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
import { categoryOptions, getTicketById, sendTicketMessage, statusOptions, updateTicket } from "../../services/api";
import type { Ticket, TicketCategory, TicketPriority, TicketStatus, UpdateTicketPayload } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";

interface EditState {
  categoriaFinal: TicketCategory;
  prioridadFinal: TicketPriority;
  estado: TicketStatus;
}

export default function TechnicianTicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const [ticket, setTicket] = useState<Ticket | undefined>();
  const [form, setForm] = useState<EditState | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [solution, setSolution] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!id) return;
    getTicketById(id)
      .then((ticketResponse) => {
        setTicket(ticketResponse);
        if (ticketResponse) {
          setForm({
            categoriaFinal: ticketResponse.categoriaFinal,
            prioridadFinal: ticketResponse.prioridadFinal,
            estado: ticketResponse.estado,
          });
          setSolution(ticketResponse.solucion ?? "");
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [id]);

  const persist = async (payload: UpdateTicketPayload, successTitle = "Cambios guardados") => {
    if (!ticket) return;
    setSaving(true);
    const updated = await updateTicket(ticket.id, payload);
    if (updated) {
      setTicket(updated);
      setForm({
        categoriaFinal: updated.categoriaFinal,
        prioridadFinal: updated.prioridadFinal,
        estado: updated.estado,
      });
      notify({ type: "success", title: successTitle, message: "El ticket fue actualizado." });
    }
    setSaving(false);
  };

  const handleSave = async () => {
    if (!form) return;
    await persist({ ...form, solucion: solution || ticket?.solucion });
    setConfirmOpen(false);
  };

  const handlePublicReply = async (message: string) => {
    if (!ticket) return;
    const updated = await sendTicketMessage(ticket.id, {
      autor: user?.nombre ?? "Tecnico",
      rol: "Tecnico",
      mensaje: message,
    });
    if (updated) {
      setTicket(updated);
      notify({ type: "success", title: "Respuesta enviada", message: "El cliente podra verla en su ticket." });
    }
  };

  const handleInternalNote = async (message: string) => {
    if (!ticket) return;
    const updated = await sendTicketMessage(ticket.id, {
      autor: user?.nombre ?? "Tecnico",
      rol: "Interno",
      mensaje: message,
      interno: true,
    });
    if (updated) {
      setTicket(updated);
      notify({ type: "success", title: "Nota interna registrada", message: "Quedo en el historial de soporte." });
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
  if (ticket.responsableId !== user?.id) {
    return <EmptyState title="Ticket no asignado" description="Este caso no pertenece a tu bandeja tecnica." />;
  }

  return (
    <div>
      <PageHeader
        title={`${ticket.codigo} - ${ticket.titulo}`}
        description="Atencion tecnica, correccion de clasificacion y resolucion del ticket asignado."
        action={
          <Link to="/tecnico/tickets">
            <Button icon={<ArrowLeft className="h-4 w-4" />} type="button" variant="secondary">
              Volver
            </Button>
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <Button
          icon={<PlayCircle className="h-4 w-4" />}
          type="button"
          variant="secondary"
          disabled={ticket.estado === "En proceso" || ticket.estado === "Resuelto" || ticket.estado === "Cerrado"}
          loading={saving}
          onClick={() => persist({ estado: "En proceso" }, "Atencion iniciada")}
        >
          Iniciar atencion
        </Button>
        <Button
          icon={<CheckCircle2 className="h-4 w-4" />}
          type="button"
          variant="secondary"
          disabled={ticket.estado === "Resuelto" || ticket.estado === "Cerrado"}
          loading={saving}
          onClick={() => persist({ estado: "Resuelto", solucion: solution || "Solucion registrada por el tecnico." }, "Ticket resuelto")}
        >
          Marcar resuelto
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Informacion del ticket" />
            <CardBody>
              <div className="grid gap-4 sm:grid-cols-2">
                <Detail label="Cliente" value={ticket.cliente} />
                <Detail label="Sistema" value={ticket.sistema} />
                <Detail label="Modulo" value={ticket.modulo} />
                <Detail label="Creacion" value={formatDate(ticket.fechaCreacion)} />
                <Detail label="Primera respuesta" value={formatDate(ticket.fechaPrimeraRespuesta)} />
                <Detail label="Resolucion" value={formatDate(ticket.fechaResolucion)} />
                <Detail label="Cierre" value={formatDate(ticket.fechaCierre)} />
              </div>
              <div className="mt-5">
                <p className="text-sm font-medium text-slate-500">Descripcion</p>
                <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">{ticket.descripcion}</p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <StatusBadge status={ticket.estado} />
                <PriorityBadge priority={ticket.prioridadFinal} />
                <CategoryBadge category={ticket.categoriaFinal} />
              </div>
              <div className="mt-5">
                <p className="text-sm font-medium text-slate-500">Archivos adjuntos</p>
                <div className="mt-2 space-y-2">
                  {ticket.archivosAdjuntos.length > 0 ? (
                    ticket.archivosAdjuntos.map((file) => (
                      <div key={file.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3 text-sm">
                        <div className="flex min-w-0 items-center gap-3">
                          <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                          <span className="truncate font-medium text-slate-800">{file.nombre}</span>
                        </div>
                        <span className="shrink-0 text-slate-500">{file.tipo} - {file.tamano}</span>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                      Sin archivos adjuntos registrados.
                    </div>
                  )}
                </div>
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
            <CardHeader title="CLASIFICACION INTELIGENTE" description="Sugerencia mock para contrastar con la clasificacion final." />
            <CardBody>
              <div className="flex items-start gap-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-md bg-white text-blue-700">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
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
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Prioridad final</p>
                  <div className="mt-2">
                    <PriorityBadge priority={form.prioridadFinal} />
                  </div>
                </div>
                <FormField label="Estado" className="sm:col-span-2">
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
                <FormField label="Solucion registrada" className="sm:col-span-2">
                  <textarea
                    className="focus-ring min-h-24 w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                    value={solution}
                    onChange={(event) => setSolution(event.target.value)}
                    placeholder={ticket.solucion ?? "Describe la solucion aplicada..."}
                  />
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
            <CardHeader title="Historial tecnico" />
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
        message="Se actualizara la clasificacion o estado final del ticket asignado."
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
