import type { TicketDetail } from "../../types/ticket";
import { ScanSearch } from "lucide-react";
import { formatDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { TicketAttachmentsPanel } from "./TicketAttachmentsPanel";
import { TicketSolutionPanel } from "./TicketSolutionPanel";

type BadgeTone = "blue" | "green" | "amber" | "rose" | "slate" | "violet" | "cyan";
type CatalogKind = "category" | "priority" | "status";

const toneByKind: Record<CatalogKind, Record<string, BadgeTone>> = {
  category: {
    error: "rose",
    requerimiento: "violet",
    configuracion: "green",
    mejora: "cyan",
    seguridad: "amber",
    rendimiento: "blue",
    documentacion: "slate",
  },
  priority: {
    baja: "slate",
    media: "cyan",
    alta: "amber",
    critica: "rose",
  },
  status: {
    pendiente: "amber",
    asignado: "violet",
    en_proceso: "blue",
    resuelto: "green",
    cerrado: "slate",
  },
};

function normalizeCatalogKey(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_");
}

function catalogTone(kind: CatalogKind, value: string | null): BadgeTone {
  if (!value) return "slate";
  return toneByKind[kind][normalizeCatalogKey(value)] ?? "slate";
}

function displayValue(value: string | null | undefined, fallback = "Sin registrar") {
  return value?.trim() || fallback;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 px-4 py-3">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function CatalogDetail({
  label,
  value,
  fallback,
  kind,
}: {
  label: string;
  value: string | null;
  fallback: string;
  kind: CatalogKind;
}) {
  const display = displayValue(value, fallback);

  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 px-4 py-3">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <div className="mt-2">
        <Badge tone={catalogTone(kind, value)}>{display}</Badge>
      </div>
    </div>
  );
}

export function TicketReadOnlyDetail({
  ticket,
  showClient = true,
  showInternalDetails = true,
  showSolution = true,
  actionPanel,
  onReviewMl,
}: {
  ticket: TicketDetail;
  showClient?: boolean;
  showInternalDetails?: boolean;
  showSolution?: boolean;
  actionPanel?: React.ReactNode;
  onReviewMl?: () => void;
}) {
  const hasSidePanel = Boolean(actionPanel || showInternalDetails || showSolution);

  return (
    <div className={hasSidePanel ? "grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.9fr)]" : "grid gap-6"}>
      <div className="space-y-6">
        {ticket.esHistorico ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-950" role="note">
            <p className="font-semibold">Registro histórico del pretest · Solo lectura</p>
            <p className="mt-1">Los datos provienen del archivo original. La ausencia de fecha de resolución no confirma que el caso siga abierto. No participa en la carga actual ni en el cierre automático.</p>
          </div>
        ) : null}
        <Card>
          <CardHeader title="Informacion del ticket" description="Datos principales del caso." />
          <CardBody className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2">
              <Detail label="Codigo" value={ticket.codigo} />
              {showClient ? <Detail label="Cliente" value={ticket.cliente} /> : null}
              <Detail label="Solicitante" value={ticket.usuarioCreador} />
              <Detail label="Sistema" value={ticket.sistema} />
              {!showInternalDetails ? <Detail label="Tecnico asignado" value={displayValue(ticket.tecnico, "Pendiente de asignacion")} /> : null}
              {!showInternalDetails ? (
                <>
                  <CatalogDetail label="Categoria" value={ticket.categoriaFinal} fallback="Pendiente" kind="category" />
                  <CatalogDetail label="Prioridad" value={ticket.prioridadFinal} fallback="Sin definir" kind="priority" />
                </>
              ) : null}
              <div className={actionPanel && showInternalDetails ? "xl:hidden" : undefined}>
                <CatalogDetail label="Estado" value={ticket.estado} fallback="Pendiente" kind="status" />
              </div>
              <Detail label="Creacion" value={formatDate(ticket.fechaCreacion)} />
            </div>
            <div className="rounded-md border border-slate-100 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase text-slate-500">Titulo</p>
              <p className="mt-1 break-words text-base font-semibold text-slate-950">{ticket.titulo}</p>
            </div>
            <div className="rounded-md border border-slate-100 bg-white px-4 py-3">
              <p className="text-xs font-semibold uppercase text-slate-500">Descripcion</p>
              <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{ticket.descripcion}</p>
            </div>
          </CardBody>
        </Card>

        {showInternalDetails ? (
          <Card>
            <CardHeader title="Decision actual" description="Valores finales aplicados al ticket." />
            <CardBody className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <CatalogDetail label="Categoria" value={ticket.categoriaFinal} fallback="Pendiente" kind="category" />
                <CatalogDetail label="Prioridad" value={ticket.prioridadFinal} fallback="Sin definir" kind="priority" />
                <Detail label="Tecnico asignado" value={displayValue(ticket.tecnico, "No asignado")} />
              </div>
              {onReviewMl ? (
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <Button type="button" variant="secondary" icon={<ScanSearch className="h-4 w-4" />} onClick={onReviewMl}>
                    Revisar decision ML
                  </Button>
                </div>
              ) : null}
            </CardBody>
          </Card>
        ) : null}

        <Card>
          <CardHeader title="Fechas" description="Registro de atencion disponible." />
          <CardBody>
            <div className="grid gap-3 md:grid-cols-2">
              {showInternalDetails ? <Detail label="Clasificacion" value={formatDate(ticket.fechaClasificacion)} /> : null}
              {showInternalDetails ? <Detail label="Asignacion" value={formatDate(ticket.fechaAsignacion)} /> : null}
              <Detail label="Resolucion" value={formatDate(ticket.fechaResolucion)} />
              <Detail label="Cierre" value={formatDate(ticket.fechaCierre)} />
              <Detail label="Ultima actualizacion" value={formatDate(ticket.fechaUltimaActualizacion)} />
            </div>
          </CardBody>
        </Card>

        <TicketAttachmentsPanel ticketId={ticket.id} readOnly={ticket.esHistorico} />
      </div>

      {hasSidePanel ? (
        <div className="space-y-6">
          {actionPanel}

          {showSolution ? <TicketSolutionPanel ticket={ticket} /> : null}
        </div>
      ) : null}
    </div>
  );
}
