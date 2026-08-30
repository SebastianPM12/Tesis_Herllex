import { MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import type { TicketMessage } from "../../types/ticket";
import { cn } from "../../utils/classNames";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { FormField, textareaClassName } from "../forms/FormField";

interface CommentsPanelProps {
  comments: TicketMessage[];
  internal?: boolean;
  onSend?: (message: string) => Promise<void> | void;
}

export function CommentsPanel({ comments, internal = false, onSend }: CommentsPanelProps) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!onSend || !message.trim()) return;
    setSending(true);
    await onSend(message.trim());
    setMessage("");
    setSending(false);
  };

  return (
    <Card>
      <CardHeader
        title={internal ? "Comentarios internos" : "Conversacion"}
        description={internal ? "Notas visibles solo para el equipo tecnico." : "Conversacion entre cliente y soporte."}
      />
      <CardBody>
        <div className="space-y-4">
          {comments.map((comment) => (
            <article
              key={comment.id}
              className={cn(
                "max-w-[92%] rounded-lg border p-4",
                comment.rol === "Cliente"
                  ? "mr-auto border-slate-200 bg-slate-50"
                  : comment.interno
                    ? "mx-auto border-amber-200 bg-amber-50"
                    : "ml-auto border-blue-200 bg-blue-50",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquare className="h-4 w-4 text-slate-500" />
                <p className="text-xs font-semibold uppercase text-slate-700">{comment.rol}</p>
                <span className="text-xs text-slate-400">{comment.fecha} {comment.hora}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">{comment.autor}</p>
              <p className="mt-2 text-sm leading-6 text-slate-600">{comment.mensaje}</p>
            </article>
          ))}
        </div>
        <div className="mt-5">
          <FormField label={internal ? "Nueva nota interna" : "Nueva respuesta"}>
            <textarea
              className={textareaClassName}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Escribe una respuesta..."
            />
          </FormField>
          <div className="mt-3 flex justify-end">
            <Button
              icon={<Send className="h-4 w-4" />}
              type="button"
              variant="secondary"
              loading={sending}
              disabled={!message.trim() || !onSend}
              onClick={handleSend}
            >
              Enviar
            </Button>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
