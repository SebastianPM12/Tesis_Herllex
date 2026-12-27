import { Download, FileText, Paperclip, Upload } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  downloadTicketAttachment,
  getApiErrorMessage,
  getTicketAttachments,
  uploadTicketAttachments,
} from "../../services/api";
import type { TicketAttachment } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { Skeleton } from "../common/Skeleton";
import { useToast } from "../common/ToastProvider";
import { AttachmentPicker, formatBytes } from "./AttachmentPicker";

export function TicketAttachmentsPanel({ ticketId, readOnly = false }: { ticketId: string; readOnly?: boolean }) {
  const { notify } = useToast();
  const { user } = useAuth();
  const canUpload = user?.rol === "cliente" && !readOnly;
  const [attachments, setAttachments] = useState<TicketAttachment[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getTicketAttachments(ticketId)
      .then(setAttachments)
      .catch((requestError) => setError(getApiErrorMessage(requestError, "No se pudieron cargar los adjuntos.")))
      .finally(() => setLoading(false));
  }, [ticketId]);

  useEffect(() => load(), [load]);

  const upload = async () => {
    if (!canUpload || files.length === 0) return;
    try {
      setUploading(true);
      const created = await uploadTicketAttachments(ticketId, files);
      setAttachments((current) => [...created, ...current]);
      setFiles([]);
      setPickerError(null);
      notify({ type: "success", title: "Evidencias adjuntadas", message: `${created.length} archivo(s) cargado(s).` });
    } catch (requestError) {
      notify({ type: "error", title: "No se pudieron adjuntar", message: getApiErrorMessage(requestError, "Revisa los archivos seleccionados.") });
    } finally {
      setUploading(false);
    }
  };

  const download = async (attachment: TicketAttachment) => {
    try {
      const blob = await downloadTicketAttachment(ticketId, attachment.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      notify({ type: "error", title: "No se pudo descargar", message: getApiErrorMessage(requestError, "El archivo no esta disponible.") });
    }
  };

  return (
    <Card>
      <CardHeader title="Evidencias" description="Archivos vinculados a esta incidencia." />
      <CardBody className="space-y-4">
        {canUpload ? <AttachmentPicker files={files} onChange={setFiles} onError={setPickerError} disabled={uploading} /> : null}
        {canUpload && pickerError ? <p className="text-sm font-medium text-rose-600">{pickerError}</p> : null}
        {canUpload && files.length > 0 ? (
          <div className="flex justify-end">
            <Button type="button" icon={<Upload className="h-4 w-4" />} loading={uploading} onClick={upload}>
              Adjuntar archivos
            </Button>
          </div>
        ) : null}

        <div className="border-t border-slate-200 pt-4">
          {loading ? (
            <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
          ) : error ? (
            <div className="flex items-center justify-between gap-3 text-sm text-rose-600">
              <span>{error}</span>
              <Button type="button" variant="secondary" size="sm" onClick={load}>Reintentar</Button>
            </div>
          ) : attachments.length === 0 ? (
            <div className="flex items-center gap-3 py-3 text-sm text-slate-500">
              <Paperclip className="h-4 w-4" />
              No hay evidencias adjuntas.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {attachments.map((attachment) => (
                <li key={attachment.id} className="flex min-w-0 items-center gap-3 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{attachment.originalName}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{formatBytes(attachment.sizeBytes)} - {attachment.user} - {formatDate(attachment.createdAt)}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Descargar"
                    aria-label={`Descargar ${attachment.originalName}`}
                    icon={<Download className="h-4 w-4" />}
                    onClick={() => download(attachment)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
