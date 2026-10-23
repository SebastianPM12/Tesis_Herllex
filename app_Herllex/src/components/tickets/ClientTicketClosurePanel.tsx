import { CheckCheck, RotateCcw, XCircle } from "lucide-react";
import { useState } from "react";
import { confirmTicketClosure, getApiErrorMessage, rejectTicketResolution } from "../../services/api";
import type { TicketDetail } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { Modal } from "../common/Modal";
import { useToast } from "../common/ToastProvider";
import { FormField, textareaClassName } from "../forms/FormField";

export function ClientTicketClosurePanel({
  ticket,
  onTicketUpdate,
}: {
  ticket: TicketDetail;
  onTicketUpdate: (ticket: TicketDetail) => void;
}) {
  const { notify } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [saving, setSaving] = useState(false);
  const isResolved = ticket.estado.trim().toUpperCase().replace(/\s+/g, "_") === "RESUELTO";
  const deadline = ticket.conformidadCorregibleHasta;
  const deadlineDate = deadline ? new Date(deadline.endsWith("Z") ? deadline : `${deadline}Z`) : null;
  const canCorrect = ticket.estado.trim().toUpperCase() === "CERRADO" && deadlineDate !== null && Date.now() <= deadlineDate.getTime();

  if (!isResolved && !canCorrect) return null;

  const handleConfirm = async () => {
    try {
      setSaving(true);
      const updated = await confirmTicketClosure(ticket.id);
      onTicketUpdate(updated);
      setConfirmOpen(false);
      notify({ type: "success", title: "Ticket cerrado", message: "Registramos tu conformidad." });
    } catch (error) {
      notify({ type: "error", title: "No se pudo cerrar el ticket", message: getApiErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!reason.trim()) {
      setReasonError("Debes indicar el motivo de la no conformidad.");
      return;
    }
    try {
      setSaving(true);
      const updated = await rejectTicketResolution(ticket.id, reason.trim(), canCorrect);
      onTicketUpdate(updated);
      setReasonOpen(false);
      setReason("");
      setReasonError("");
      notify({ type: "success", title: "No conformidad registrada", message: "El ticket volvio a atencion con el mismo tecnico." });
    } catch (error) {
      notify({ type: "error", title: "No se pudo registrar", message: getApiErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader title={isResolved ? "Validar solucion" : "Corregir conformidad"} description={isResolved ? "Revisa la solucion antes de decidir." : `Puedes corregir tu decision hasta ${formatDate(deadline)}.`} />
        <CardBody className="space-y-4">
          {isResolved ? <div className="flex flex-wrap gap-2">
            <Button icon={<CheckCheck className="h-4 w-4" />} type="button" onClick={() => setConfirmOpen(true)}>Conforme</Button>
            <Button icon={<XCircle className="h-4 w-4" />} type="button" variant="secondary" onClick={() => setReasonOpen(true)}>No conforme</Button>
          </div> : <Button icon={<RotateCcw className="h-4 w-4" />} type="button" variant="secondary" onClick={() => setReasonOpen(true)}>Corregir conformidad</Button>}
        </CardBody>
      </Card>
      <ConfirmDialog
        open={confirmOpen}
        title="Dar conformidad"
        message="El ticket quedara cerrado. Puedes corregir esta decision durante las siguientes 24 horas."
        confirmText="Conforme y cerrar"
        loading={saving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
      />
      <Modal open={reasonOpen} title={canCorrect ? "Corregir conformidad" : "Registrar no conformidad"} onClose={() => { if (!saving) setReasonOpen(false); }} footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={() => setReasonOpen(false)}>Cancelar</Button>
          <Button type="button" loading={saving} onClick={handleReject}>Enviar no conformidad</Button>
        </div>
      }>
        <FormField label="Motivo de no conformidad *" error={reasonError || undefined}>
          <textarea className={textareaClassName} value={reason} maxLength={5000} onChange={(event) => { setReason(event.target.value); setReasonError(""); }} placeholder="Explica que problema persiste." />
        </FormField>
      </Modal>
    </>
  );
}
