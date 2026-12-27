import { AlertTriangle, CheckCircle2, ListChecks, Lock, Play, RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getApiErrorMessage,
  getTicketStatuses,
  updateTicketStatus,
  changeTicketStatusExceptionally,
} from "../../services/api";
import type { TicketCatalogOption, TicketDetail } from "../../types/ticket";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { SearchableSelect } from "../common/SearchableSelect";
import { Skeleton } from "../common/Skeleton";
import { useToast } from "../common/ToastProvider";
import { FormField, textareaClassName } from "../forms/FormField";

type TicketActionRole = "admin" | "tecnico" | "supervisor";
type ActionKey = "status" | "resolution";
type ConfirmAction = "reopen" | "resolution";

interface TicketActionsPanelProps {
  ticket: TicketDetail;
  role: TicketActionRole;
  onTicketUpdate: (ticket: TicketDetail) => void;
}

const STATUS_PENDING = "PENDIENTE";
const STATUS_ASSIGNED = "ASIGNADO";
const STATUS_IN_PROGRESS = "EN_PROCESO";
const STATUS_RESOLVED = "RESUELTO";
const STATUS_CLOSED = "CERRADO";

const STATUS_LABELS: Record<string, string> = {
  [STATUS_PENDING]: "Pendiente",
  [STATUS_ASSIGNED]: "Asignado",
  [STATUS_IN_PROGRESS]: "En proceso",
  [STATUS_RESOLVED]: "Resuelto",
  [STATUS_CLOSED]: "Cerrado",
};

const STATUS_TONES = {
  [STATUS_PENDING]: "amber",
  [STATUS_ASSIGNED]: "violet",
  [STATUS_IN_PROGRESS]: "blue",
  [STATUS_RESOLVED]: "green",
  [STATUS_CLOSED]: "slate",
} as const;

function normalizeStatusName(value: string | null | undefined) {
  return (value ?? "").trim().toUpperCase().replace(/\s+/g, "_");
}

function findStatus(statuses: TicketCatalogOption[], statusName: string) {
  return statuses.find((status) => normalizeStatusName(status.nombre) === statusName || normalizeStatusName(status.label) === statusName);
}

function allowedAdminStatusNames(currentStatusName: string, hasAssignedTechnician: boolean, hasSolution: boolean) {
  const candidates = hasAssignedTechnician
    ? [STATUS_ASSIGNED, STATUS_IN_PROGRESS, ...(hasSolution ? [STATUS_RESOLVED] : [])]
    : [STATUS_PENDING];
  if (currentStatusName === STATUS_RESOLVED && hasSolution) candidates.push(STATUS_CLOSED);
  return candidates.filter((status) => status !== currentStatusName);
}

function resolutionDraft(ticket: TicketDetail) {
  return normalizeStatusName(ticket.estado) === STATUS_IN_PROGRESS ? "" : ticket.solucion ?? "";
}

export function TicketActionsPanel({ ticket, role, onTicketUpdate }: TicketActionsPanelProps) {
  const { notify } = useToast();
  const [statuses, setStatuses] = useState<TicketCatalogOption[]>([]);
  const [statusId, setStatusId] = useState("");
  const [solution, setSolution] = useState(resolutionDraft(ticket));
  const [solutionError, setSolutionError] = useState<string | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [saving, setSaving] = useState<ActionKey | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const savingRef = useRef(false);

  const canSupervise = role === "supervisor";
  const canChangeStatus = role === "admin" || role === "supervisor";
  const currentStatusName = normalizeStatusName(ticket.estado);
  const hasAssignedTechnician = Boolean(ticket.tecnicoAsignadoId);
  const hasAssignmentMismatch = currentStatusName === STATUS_PENDING && hasAssignedTechnician;
  const isClosed = currentStatusName === STATUS_CLOSED;
  const isAssigned = currentStatusName === STATUS_ASSIGNED;
  const isResolved = currentStatusName === STATUS_RESOLVED;
  const isInProgress = currentStatusName === STATUS_IN_PROGRESS;
  const solutionText = solution.trim();
  const selectedStatus = useMemo(() => statuses.find((item) => item.id === ticket.estadoId), [statuses, ticket.estadoId]);
  const currentStatusLabel = selectedStatus?.label ?? STATUS_LABELS[currentStatusName] ?? ticket.estado;
  const currentStatusTone = STATUS_TONES[currentStatusName as keyof typeof STATUS_TONES] ?? "slate";
  const selectedTargetStatus = useMemo(() => statuses.find((item) => item.id === statusId), [statuses, statusId]);
  const selectedTargetName = normalizeStatusName(selectedTargetStatus?.nombre ?? selectedTargetStatus?.label);
  const inProgressStatus = useMemo(() => findStatus(statuses, STATUS_IN_PROGRESS), [statuses]);
  const resolvedStatus = useMemo(() => findStatus(statuses, STATUS_RESOLVED), [statuses]);
  const visibleStatuses = useMemo(() => {
    if (!canChangeStatus) return [];
    const allowedNames = allowedAdminStatusNames(currentStatusName, hasAssignedTechnician, Boolean(ticket.solucion?.trim()));
    return statuses.filter((status) => allowedNames.includes(normalizeStatusName(status.nombre)) || allowedNames.includes(normalizeStatusName(status.label)));
  }, [currentStatusName, hasAssignedTechnician, canChangeStatus, statuses, ticket.solucion]);
  const statusOptions = useMemo(() => visibleStatuses.map((status) => ({ value: status.id, label: status.label })), [visibleStatuses]);

  const canSaveStatus = Boolean(canChangeStatus && statusId && selectedTargetStatus);
  const canResolve = role === "tecnico" && !isClosed && isInProgress && Boolean(resolvedStatus);
  const canStart = role === "tecnico" && !isClosed && isAssigned && Boolean(inProgressStatus);
  const isReopenTarget = (isResolved || isClosed) && selectedTargetName === STATUS_IN_PROGRESS;

  useEffect(() => {
    setStatusId("");
    setSolution(resolutionDraft(ticket));
    setSolutionError(null);
    setConfirmAction(null);
  }, [ticket]);

  useEffect(() => {
    let active = true;
    setLoadingOptions(true);
    setOptionsError(null);

    getTicketStatuses()
      .then((response) => {
        if (!active) return;
        setStatuses(response);
      })
      .catch((error) => {
        if (!active) return;
        setOptionsError(getApiErrorMessage(error, "No se pudieron cargar las opciones del ticket."));
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const resetDraft = (key: ActionKey) => {
    if (key === "status") setStatusId("");
    if (key === "resolution") {
      setSolution(resolutionDraft(ticket));
      setSolutionError(null);
    }
  };

  const runAction = async (key: ActionKey, action: () => Promise<TicketDetail>, successTitle: string) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      setSaving(key);
      const updated = await action();
      onTicketUpdate(updated);
      setStatusId("");
      setSolution(resolutionDraft(updated));
      notify({ type: "success", title: successTitle, message: `${updated.codigo} actualizado.` });
      return true;
    } catch (error) {
      resetDraft(key);
      notify({ type: "error", title: "No se pudo actualizar", message: getApiErrorMessage(error) });
      return false;
    } finally {
      savingRef.current = false;
      setSaving(null);
    }
  };

  const submitStatusChange = () => changeTicketStatusExceptionally(ticket.id, statusId);

  const submitResolution = () => {
    if (!resolvedStatus) return Promise.resolve(ticket);
    return updateTicketStatus(ticket.id, resolvedStatus.id, solutionText);
  };

  const submitStart = () => {
    if (!inProgressStatus) return Promise.resolve(ticket);
    return updateTicketStatus(ticket.id, inProgressStatus.id);
  };

  const requestStatusChange = () => {
    if (!canSaveStatus) return;
    if (isReopenTarget) {
      setConfirmAction("reopen");
      return;
    }
    void runAction("status", submitStatusChange, "Estado actualizado");
  };

  const requestResolution = () => {
    if (!canResolve) return;
    if (!solutionText) {
      setSolutionError("La solucion es obligatoria para resolver el ticket.");
      return;
    }
    setConfirmAction("resolution");
  };

  const confirmStatusChange = async () => {
    if (await runAction("status", submitStatusChange, "Ticket reabierto")) setConfirmAction(null);
  };

  const confirmResolution = async () => {
    if (await runAction("resolution", submitResolution, "Ticket marcado como resuelto")) setConfirmAction(null);
  };

  if (loadingOptions) {
    return (
      <Card>
        <CardHeader title="Gestion del ticket" />
        <CardBody className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </CardBody>
      </Card>
    );
  }

  if (optionsError) {
    return (
      <Card>
        <CardHeader title="Gestion del ticket" />
        <CardBody>
          <p className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{optionsError}</p>
        </CardBody>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader title="Gestion del ticket" />
        <CardBody className="space-y-4">
          {isClosed ? (
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">
              <Lock className="h-4 w-4" />
              {canChangeStatus ? "Ticket cerrado. Solo se permiten correcciones excepcionales autorizadas." : "Ticket cerrado. La gestion queda en modo lectura."}
            </div>
          ) : null}

          <ActionRow icon={isResolved ? <RotateCcw className="h-4 w-4" /> : <ListChecks className="h-4 w-4" />} label="Estado operativo" className={canStart || hasAssignmentMismatch ? "" : "hidden xl:block"}>
            <div className="space-y-3">
              <div className="flex min-h-10 flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2">
                <div>
                  <p className="hidden text-xs font-medium text-slate-500 xl:block">Estado actual</p>
                  <div className="hidden xl:mt-1 xl:block">
                    <Badge tone={currentStatusTone}>{currentStatusLabel}</Badge>
                  </div>
                </div>
                {canStart ? (
                  <Button
                    icon={<Play className="h-4 w-4" />}
                    type="button"
                    loading={saving === "status"}
                    disabled={saving !== null}
                    onClick={() => runAction("status", submitStart, "Atencion iniciada")}
                  >
                    Iniciar atencion
                  </Button>
                ) : null}
              </div>

              {hasAssignmentMismatch ? (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    {canSupervise
                      ? "Este dato historico tiene tecnico asignado y estado Pendiente. Revisa la decision ML o cambia a Asignado para sincronizarlo de forma controlada."
                      : canChangeStatus
                        ? "Este dato historico tiene tecnico asignado y estado Pendiente. Usa un cambio excepcional a Asignado para sincronizarlo."
                        : "Este dato historico tiene tecnico asignado y estado Pendiente. Un administrador o supervisor debe sincronizarlo antes de iniciar la atencion."}
                  </p>
                </div>
              ) : null}

            </div>
          </ActionRow>

          {canChangeStatus && visibleStatuses.length > 0 ? (
            <ActionRow icon={<RotateCcw className="h-4 w-4" />} label="Correccion excepcional de estado">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <FormField label="Estado de destino">
                  <SearchableSelect value={statusId} options={statusOptions} placeholder="Seleccionar estado" searchPlaceholder="Buscar estado..." emptyMessage="Sin cambios disponibles" onChange={setStatusId} />
                </FormField>
                <Button className="self-end" icon={<Save className="h-4 w-4" />} type="button" variant="secondary" loading={saving === "status"} disabled={!canSaveStatus || saving !== null} onClick={requestStatusChange}>Aplicar cambio</Button>
              </div>
            </ActionRow>
          ) : null}

          {isInProgress && role === "tecnico" ? (
            <ActionRow icon={<CheckCircle2 className="h-4 w-4" />} label="Resolucion">
              <div className="space-y-3">
                <FormField label="Solucion *" error={solutionError ?? undefined}>
                  <textarea
                    className={textareaClassName}
                    value={solution}
                    maxLength={5000}
                    disabled={isClosed}
                    onChange={(event) => {
                      setSolution(event.target.value);
                      setSolutionError(null);
                    }}
                    placeholder="Describe que se hizo para resolver la incidencia."
                  />
                </FormField>
                <div className="flex justify-end">
                  <Button
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    type="button"
                    loading={saving === "resolution"}
                    disabled={!canResolve || saving !== null}
                    onClick={requestResolution}
                  >
                    Marcar como resuelto
                  </Button>
                </div>
              </div>
            </ActionRow>
          ) : null}

        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmAction === "reopen"}
        title="Reabrir ticket"
        message="El ticket volvera a estado En proceso y continuara disponible para gestion tecnica."
        confirmText="Reabrir"
        loading={saving === "status"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={confirmStatusChange}
      />
      <ConfirmDialog
        open={confirmAction === "resolution"}
        title="Marcar ticket como resuelto"
        message="La solucion quedara registrada y el estado cambiara a Resuelto en una sola operacion."
        confirmText="Marcar como resuelto"
        loading={saving === "resolution"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={confirmResolution}
      />
    </>
  );
}

function ActionRow({ icon, label, children, className = "" }: { icon: React.ReactNode; label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-md border border-slate-100 bg-slate-50 p-4 ${className}`}>
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-600 ring-1 ring-slate-200">{icon}</span>
        {label}
      </div>
      {children}
    </div>
  );
}
