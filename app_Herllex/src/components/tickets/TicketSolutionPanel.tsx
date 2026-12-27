import { ChevronDown } from "lucide-react";
import type { TicketDetail } from "../../types/ticket";
import { Card, CardBody, CardHeader } from "../common/Card";

const rejectionEvents = new Set(["CLIENTE_NO_CONFORME", "ADMIN_NO_CONFORME", "CONFORMIDAD_CORREGIDA"]);

function normalizeStatus(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "_");
}

export function TicketSolutionPanel({ ticket }: { ticket: TicketDetail }) {
  const status = normalizeStatus(ticket.estado);
  const solution = ticket.solucion?.trim() || null;
  const inProgress = status === "EN_PROCESO";
  const resolved = status === "RESUELTO";
  const closed = status === "CERRADO";
  const lastReturnToWork = [...ticket.historial].reverse().find((item) => item.valorNuevo === "EN_PROCESO");
  const rejection = inProgress && lastReturnToWork && rejectionEvents.has(lastReturnToWork.tipoEventoCodigo)
    ? lastReturnToWork : null;
  const reasonMarker = "Motivo: ";
  const reasonStart = rejection?.descripcion.indexOf(reasonMarker) ?? -1;
  const reason = rejection && reasonStart >= 0 ? rejection.descripcion.slice(reasonStart + reasonMarker.length).trim() : null;
  const lastClosure = [...ticket.historial].reverse().find((item) => item.valorNuevo === "CERRADO");
  const accepted = closed && lastClosure?.tipoEventoCodigo === "TICKET_CERRADO";

  const title = resolved ? "Solucion propuesta" : accepted ? "Solucion aceptada" : closed ? "Solucion registrada" : "Nueva solucion pendiente";
  const description = resolved ? "El creador del ticket puede evaluar esta solucion."
    : closed ? "Solucion con la que se cerro el ticket."
    : "La atencion continua hasta registrar una nueva solucion.";

  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="space-y-4">
        {resolved || closed ? (
          <p className="whitespace-pre-line break-words text-sm leading-6 text-slate-700">{solution ?? "Sin solucion registrada"}</p>
        ) : (
          <>
            {rejection ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <p className="font-semibold">Se solicito una nueva revision</p>
                <p className="mt-1">El ticket sigue en atencion{ticket.tecnico ? ` con ${ticket.tecnico}` : ""}.</p>
                {reason ? <p className="mt-2 whitespace-pre-line break-words"><span className="font-semibold">Motivo de no conformidad:</span> {reason}</p> : null}
                <p className="mt-2">La nueva solucion esta pendiente de registro.</p>
              </div>
            ) : (
              <p className="text-sm text-slate-600">El tecnico registrara una nueva solucion cuando termine la atencion.</p>
            )}
            {solution ? (
              <details className="group rounded-md border border-slate-200 bg-slate-50">
                <summary className="focus-ring flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-slate-700">
                  Ver solucion anterior
                  <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
                </summary>
                <div className="border-t border-slate-200 px-4 py-3">
                  <p className="text-xs font-medium text-slate-500">{rejection ? "No aceptada" : "Registrada en una atencion previa"}</p>
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{solution}</p>
                </div>
              </details>
            ) : null}
          </>
        )}
      </CardBody>
    </Card>
  );
}
