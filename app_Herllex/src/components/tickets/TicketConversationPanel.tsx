import { Lock, MessageSquare, RefreshCw, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../../context/AuthContext";
import { createTicketMessage, getApiErrorMessage, getTicketMessages } from "../../services/api";
import type { TicketMessageItem } from "../../types/ticket";
import { cn } from "../../utils/classNames";
import { formatDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { Skeleton } from "../common/Skeleton";
import { FormField, textareaClassName } from "../forms/FormField";

interface TicketConversationPanelProps {
  ticketId: string;
  allowInternal?: boolean;
  readOnly?: boolean;
  onMessageCreated?: () => void | Promise<void>;
}

function sortMessages(messages: TicketMessageItem[]) {
  return [...messages].sort((left, right) => new Date(left.fecha).getTime() - new Date(right.fecha).getTime());
}

export function TicketConversationPanel({ ticketId, allowInternal = false, readOnly = false, onMessageCreated }: TicketConversationPanelProps) {
  const { user } = useAuth();
  const messagesAreaRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<TicketMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getTicketMessages(ticketId)
      .then((items) => setMessages(items))
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar la conversacion.")))
      .finally(() => setLoading(false));
  }, [ticketId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (loading || messages.length === 0) return;
    const messagesArea = messagesAreaRef.current;
    if (!messagesArea) return;
    messagesArea.scrollTo({ top: messagesArea.scrollHeight, behavior: "smooth" });
  }, [loading, messages.length]);

  const canSend = useMemo(() => draft.trim().length > 0 && !sending && !readOnly, [draft, sending, readOnly]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || readOnly) return;

    setSending(true);
    setErrorMessage(null);
    try {
      const created = await createTicketMessage(ticketId, {
        mensaje: message,
        ...(allowInternal && internal ? { es_interno: true } : {}),
      });
      setMessages((current) => sortMessages([...current.filter((item) => item.id !== created.id), created]));
      setDraft("");
      setInternal(false);
      await onMessageCreated?.();
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "No se pudo enviar el mensaje."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader title="Conversacion" description="Mensajes reales registrados para este ticket." />
      <CardBody className="flex min-h-0 flex-col gap-5">
        {errorMessage ? (
          <div className="shrink-0 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <p>{errorMessage}</p>
            <Button
              className="mt-3"
              icon={<RefreshCw className="h-4 w-4" />}
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadMessages}
            >
              Reintentar
            </Button>
          </div>
        ) : null}

        {loading ? (
          <div className="max-h-[54vh] min-h-[220px] space-y-3 overflow-y-auto pr-2 xl:max-h-[560px]">
            <Skeleton className="h-24" />
            <Skeleton className="ml-auto h-24 max-w-[86%]" />
            <Skeleton className="h-20 max-w-[78%]" />
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
            <MessageSquare className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-900">No hay mensajes todavia.</p>
            <p className="mt-1 text-sm text-slate-500">La conversacion aparecera cuando se registre una respuesta.</p>
          </div>
        ) : (
          <div ref={messagesAreaRef} className="max-h-[54vh] min-h-[260px] space-y-4 overflow-y-auto pr-2 xl:max-h-[560px]" tabIndex={0}>
            {messages.map((message) => {
              const isOwnMessage = user?.id === message.usuarioId;
              const isInternal = message.esInterno;

              return (
                <article
                  key={message.id}
                  className={cn(
                    "max-w-[94%] rounded-md border px-4 py-3 shadow-sm",
                    isInternal
                      ? "mx-auto border-amber-200 bg-amber-50"
                      : isOwnMessage
                        ? "ml-auto border-blue-200 bg-blue-50"
                        : "mr-auto border-slate-200 bg-slate-50",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-950">{message.usuario}</p>
                    <Badge tone={isInternal ? "amber" : "slate"}>{isInternal ? "Interno" : message.rol}</Badge>
                    <span className="text-xs text-slate-500">{formatDate(message.fecha)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{message.mensaje}</p>
                </article>
              );
            })}
          </div>
        )}

        {readOnly ? (
          <div className="flex shrink-0 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">
            <Lock className="h-4 w-4" />
            Ticket cerrado. La conversacion esta disponible solo para consulta.
          </div>
        ) : (
          <form className="shrink-0 space-y-3 border-t border-slate-100 pt-5" onSubmit={handleSubmit}>
            <FormField label="Nueva respuesta">
              <textarea
                className={textareaClassName}
                value={draft}
                maxLength={3000}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Escribe una respuesta..."
              />
            </FormField>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {allowInternal ? (
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    type="checkbox"
                    checked={internal}
                    onChange={(event) => setInternal(event.target.checked)}
                  />
                  Nota interna
                </label>
              ) : (
                <span />
              )}
              <Button icon={<Send className="h-4 w-4" />} type="submit" loading={sending} disabled={!canSend}>
                Enviar
              </Button>
            </div>
          </form>
        )}
      </CardBody>
    </Card>
  );
}