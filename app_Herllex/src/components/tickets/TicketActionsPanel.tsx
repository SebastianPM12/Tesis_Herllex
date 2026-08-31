import { CheckCircle2, Flag, ListChecks, Lock, RotateCcw, Save, Tags, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  assignTicket,
  getApiErrorMessage,
  getTechnicians,
  getTicketCategories,
  getTicketPriorities,
  getTicketStatuses,
  updateTicketClassification,
  updateTicketPriority,
  updateTicketStatus,
} from "../../services/api";
import type { TicketCatalogOption, TicketDetail } from "../../types/ticket";
import type { User } from "../../types/user";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { SearchableSelect } from "../common/SearchableSelect";
import { Skeleton } from "../common/Skeleton";
import { useToast } from "../common/ToastProvider";
import { FormField, textareaClassName } from "../forms/FormField";

type TicketActionRole = "admin" | "tecnico";
type ActionKey = "assignment" | "status" | "classification" | "priority" | "resolution" | "closure";
type ConfirmAction = "reopen" | "resolution" | "closure";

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

function normalizeStatusName(value: string | null | undefined) {
  return (value ?? "").trim().toUpperCase().replace(/\s+/g, "_");
}

function findStatus(statuses: TicketCatalogOption[], statusName: string) {
  return statuses.find((status) => normalizeStatusName(status.nombre) === statusName || normalizeStatusName(status.label) === statusName);
}

function allowedGenericStatusNames(currentStatusName: string, isAdmin: boolean) {
  if (isAdmin) {
    if (currentStatusName === STATUS_PENDING) return [STATUS_ASSIGNED];
    if (currentStatusName === STATUS_ASSIGNED) return [STATUS_PENDING, STATUS_IN_PROGRESS];
    if (currentStatusName === STATUS_IN_PROGRESS) return [STATUS_ASSIGNED];
    if (currentStatusName === STATUS_RESOLVED) return [STATUS_IN_PROGRESS];
    return [];
  }

  if (currentStatusName === STATUS_ASSIGNED) return [STATUS_IN_PROGRESS];
  return [];
}

export function TicketActionsPanel({ ticket, role, onTicketUpdate }: TicketActionsPanelProps) {
  const { notify } = useToast();
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [categories, setCategories] = useState<TicketCatalogOption[]>([]);
  const [priorities, setPriorities] = useState<TicketCatalogOption[]>([]);
  const [statuses, setStatuses] = useState<TicketCatalogOption[]>([]);
  const [technicianId, setTechnicianId] = useState(ticket.tecnicoAsignadoId ?? "");
  const [statusId, setStatusId] = useState("");
  const [categoryId, setCategoryId] = useState(ticket.categoriaFinalId ?? "");
  const [priorityId, setPriorityId] = useState(ticket.prioridadFinalId ?? "");
  const [solution, setSolution] = useState(ticket.solucion ?? "");
  const [solutionError, setSolutionError] = useState<string | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [saving, setSaving] = useState<ActionKey | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const isAdmin = role === "admin";
  const currentStatusName = normalizeStatusName(ticket.estado);
  const isClosed = currentStatusName === STATUS_CLOSED;
  const isResolved = currentStatusName === STATUS_RESOLVED;
  const isInProgress = currentStatusName === STATUS_IN_PROGRESS;
  const solutionText = solution.trim();
  const selectedStatus = useMemo(() => statuses.find((item) => item.id === ticket.estadoId), [statuses, ticket.estadoId]);
  const selectedTargetStatus = useMemo(() => statuses.find((item) => item.id === statusId), [statuses, statusId]);
  const selectedTargetName = normalizeStatusName(selectedTargetStatus?.nombre ?? selectedTargetStatus?.label);
  const resolvedStatus = useMemo(() => findStatus(statuses, STATUS_RESOLVED), [statuses]);
  const closedStatus = useMemo(() => findStatus(statuses, STATUS_CLOSED), [statuses]);
  const visibleStatuses = useMemo(() => {
    const allowedNames = allowedGenericStatusNames(currentStatusName, isAdmin);
    return statuses.filter((status) => allowedNames.includes(normalizeStatusName(status.nombre)) || allowedNames.includes(normalizeStatusName(status.label)));
  }, [currentStatusName, isAdmin, statuses]);
  const technicianOptions = useMemo(() => technicians.map((technician) => ({ value: technician.id, label: technician.nombre })), [technicians]);
  const statusOptions = useMemo(() => visibleStatuses.map((status) => ({ value: status.id, label: status.label })), [visibleStatuses]);
  const categoryOptions = useMemo(() => categories.map((category) => ({ value: category.id, label: category.label })), [categories]);
  const priorityOptions = useMemo(() => priorities.map((priority) => ({ value: priority.id, label: priority.label })), [priorities]);

  const canSaveAssignment = isAdmin && !isClosed && technicianId && technicianId !== (ticket.tecnicoAsignadoId ?? "");
  const canSaveStatus = Boolean(statusId && selectedTargetStatus && !isClosed);
  const canSaveCategory = !isClosed && categoryId && categoryId !== (ticket.categoriaFinalId ?? "");
  const canSavePriority = isAdmin && !isClosed && priorityId && priorityId !== (ticket.prioridadFinalId ?? "");
  const canResolve = !isClosed && isInProgress && Boolean(resolvedStatus);
  const canClose = isAdmin && isResolved && Boolean(closedStatus) && solutionText.length > 0;
  const isReopenTarget = isResolved && selectedTargetName === STATUS_IN_PROGRESS;

  useEffect(() => {
    setTechnicianId(ticket.tecnicoAsignadoId ?? "");
    setStatusId("");
    setCategoryId(ticket.categoriaFinalId ?? "");
    setPriorityId(ticket.prioridadFinalId ?? "");
    setSolution(ticket.solucion ?? "");
    setSolutionError(null);
    setConfirmAction(null);
  }, [ticket]);

  useEffect(() => {
    let active = true;
    setLoadingOptions(true);
    setOptionsError(null);

    const requests: Array<Promise<unknown>> = [getTicketCategories(), getTicketStatuses()];
    if (isAdmin) {
      requests.push(getTicketPriorities(), getTechnicians());
    }

    Promise.all(requests)
      .then((responses) => {
        if (!active) return;
        setCategories(responses[0] as TicketCatalogOption[]);
        setStatuses(responses[1] as TicketCatalogOption[]);
        if (isAdmin) {
          setPriorities(responses[2] as TicketCatalogOption[]);
          setTechnicians((responses[3] as User[]).filter((user) => user.backendRol === "TECNICO" && user.activo !== false));
        }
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
  }, [isAdmin]);

  const runAction = async (key: ActionKey, action: () => Promise<TicketDetail>, successTitle: string) => {
    try {
      setSaving(key);
      const updated = await action();
      onTicketUpdate(updated);
      setStatusId("");
      setSolution(updated.solucion ?? "");
      notify({ type: "success", title: successTitle, message: `${updated.codigo} actualizado.` });
    } catch (error) {
      notify({ type: "error", title: "No se pudo actualizar", message: getApiErrorMessage(error) });
    } finally {
      setSaving(null);
    }
  };

  const submitStatusChange = () => updateTicketStatus(ticket.id, statusId);

  const submitResolution = () => {
    if (!resolvedStatus) return Promise.resolve(ticket);
    return updateTicketStatus(ticket.id, resolvedStatus.id, solutionText);
  };

  const submitClose = () => {
    if (!closedStatus) return Promise.resolve(ticket);
    return updateTicketStatus(ticket.id, closedStatus.id);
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
    await runAction("status", submitStatusChange, "Ticket reabierto");
    setConfirmAction(null);
  };

  const confirmResolution = async () => {
    await runAction("resolution", submitResolution, "Ticket marcado como resuelto");
    setConfirmAction(null);
  };

  const confirmClosure = async () => {
    await runAction("closure", submitClose, "Ticket cerrado");
    setConfirmAction(null);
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
        <CardHeader title="Gestion del ticket" description={selectedStatus ? `Estado actual: ${selectedStatus.label}` : undefined} />
        <CardBody className="space-y-4">
          {isClosed ? (
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">
              <Lock className="h-4 w-4" />
              Ticket cerrado. La gestion queda en modo lectura.
            </div>
          ) : null}

          {isAdmin ? (
            <ActionRow icon={<UserCheck className="h-4 w-4" />} label="Tecnico asignado">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <FormField label="Tecnico">
                  <SearchableSelect
                    value={technicianId}
                    options={technicianOptions}
                    placeholder="Seleccionar tecnico"
                    searchPlaceholder="Buscar tecnico..."
                    emptyMessage="Sin tecnicos encontrados"
                    disabled={isClosed}
                    onChange={setTechnicianId}
                  />
                </FormField>
                <Button
                  className="self-end"
                  icon={<Save className="h-4 w-4" />}
                  type="button"
                  variant="secondary"
                  loading={saving === "assignment"}
                  disabled={!canSaveAssignment || saving !== null}
                  onClick={() => runAction("assignment", () => assignTicket(ticket.id, technicianId), "Tecnico asignado")}
                >
                  Guardar
                </Button>
              </div>
            </ActionRow>
          ) : null}

          {visibleStatuses.length > 0 ? (
            <ActionRow icon={isResolved ? <RotateCcw className="h-4 w-4" /> : <ListChecks className="h-4 w-4" />} label={isResolved ? "Reapertura" : "Estado operativo"}>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <FormField label={isResolved ? "Nuevo estado" : "Estado"}>
                  <SearchableSelect
                    value={statusId}
                    options={statusOptions}
                    placeholder={isResolved ? "Seleccionar reapertura" : "Seleccionar estado"}
                    searchPlaceholder="Buscar estado..."
                    emptyMessage="Sin estados disponibles"
                    disabled={isClosed}
                    onChange={setStatusId}
                  />
                </FormField>
                <Button
                  className="self-end"
                  icon={isResolved ? <RotateCcw className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                  type="button"
                  variant="secondary"
                  loading={saving === "status"}
                  disabled={!canSaveStatus || saving !== null}
                  onClick={requestStatusChange}
                >
                  {isResolved ? "Reabrir" : "Guardar"}
                </Button>
              </div>
            </ActionRow>
          ) : null}

          {isInProgress ? (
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

          {isAdmin && isResolved ? (
            <ActionRow icon={<Lock className="h-4 w-4" />} label="Cierre">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">Cerrar definitivamente el ticket resuelto.</p>
                <Button
                  icon={<Lock className="h-4 w-4" />}
                  type="button"
                  variant="secondary"
                  loading={saving === "closure"}
                  disabled={!canClose || saving !== null}
                  onClick={() => setConfirmAction("closure")}
                >
                  Cerrar ticket
                </Button>
              </div>
            </ActionRow>
          ) : null}

          <ActionRow icon={<Tags className="h-4 w-4" />} label="Clasificacion final">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <FormField label="Categoria">
                <SearchableSelect
                  value={categoryId}
                  options={categoryOptions}
                  placeholder="Pendiente"
                  searchPlaceholder="Buscar categoria..."
                  emptyMessage="Sin categorias encontradas"
                  disabled={isClosed}
                  onChange={setCategoryId}
                />
              </FormField>
              <Button
                className="self-end"
                icon={<Save className="h-4 w-4" />}
                type="button"
                variant="secondary"
                loading={saving === "classification"}
                disabled={!canSaveCategory || saving !== null}
                onClick={() => runAction("classification", () => updateTicketClassification(ticket.id, categoryId), "Clasificacion actualizada")}
              >
                Guardar
              </Button>
            </div>
          </ActionRow>

          {isAdmin ? (
            <ActionRow icon={<Flag className="h-4 w-4" />} label="Prioridad final">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <FormField label="Prioridad">
                  <SearchableSelect
                    value={priorityId}
                    options={priorityOptions}
                    placeholder="Sin definir"
                    searchPlaceholder="Buscar prioridad..."
                    emptyMessage="Sin prioridades encontradas"
                    disabled={isClosed}
                    onChange={setPriorityId}
                  />
                </FormField>
                <Button
                  className="self-end"
                  icon={<Save className="h-4 w-4" />}
                  type="button"
                  variant="secondary"
                  loading={saving === "priority"}
                  disabled={!canSavePriority || saving !== null}
                  onClick={() => runAction("priority", () => updateTicketPriority(ticket.id, priorityId), "Prioridad actualizada")}
                >
                  Guardar
                </Button>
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
      <ConfirmDialog
        open={confirmAction === "closure"}
        title="Cerrar ticket"
        message="El ticket quedara cerrado definitivamente y la gestion pasara a modo lectura."
        confirmText="Cerrar ticket"
        loading={saving === "closure"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={confirmClosure}
      />
    </>
  );
}

function ActionRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-600 ring-1 ring-slate-200">{icon}</span>
        {label}
      </div>
      {children}
    </div>
  );
}