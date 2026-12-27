import { CheckCircle2, Pencil, Save, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  getApiErrorMessage, getTechnicians, getTicketCategories, getTicketMlReviews,
  getTicketPriorities, reviewTicketMlDecision,
} from "../../services/api";
import type { TicketCatalogOption, TicketDetail, TicketMlReviewItem } from "../../types/ticket";
import type { User } from "../../types/user";
import { formatDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { SearchableSelect } from "../common/SearchableSelect";
import { useToast } from "../common/ToastProvider";

interface Props {
  ticket: TicketDetail;
  onClose: () => void;
  onTicketUpdate: (ticket: TicketDetail) => void;
  onReviewSaved: () => void;
}

export function TicketMlReviewDrawer({ ticket, onClose, onTicketUpdate, onReviewSaved }: Props) {
  const { notify } = useToast();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const confirmationOpenRef = useRef(false);
  const [categories, setCategories] = useState<TicketCatalogOption[]>([]);
  const [priorities, setPriorities] = useState<TicketCatalogOption[]>([]);
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [reviews, setReviews] = useState<TicketMlReviewItem[]>([]);
  const [editable, setEditable] = useState(false);
  const [categoryId, setCategoryId] = useState(ticket.categoriaFinalId ?? "");
  const [priorityId, setPriorityId] = useState(ticket.prioridadFinalId ?? "");
  const [technicianId, setTechnicianId] = useState(ticket.tecnicoAsignadoId ?? "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  confirmationOpenRef.current = confirmationOpen;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (confirmationOpenRef.current) return;
      if (event.key === "Escape") {
        if (panelRef.current?.querySelector('[aria-haspopup="listbox"][aria-expanded="true"]')) return;
        event.preventDefault();
        onClose();
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    Promise.all([getTicketCategories(), getTicketPriorities(), getTechnicians(), getTicketMlReviews(ticket.id)])
      .then(([loadedCategories, loadedPriorities, loadedTechnicians, loadedReviews]) => {
        if (!active) return;
        setCategories(loadedCategories);
        setPriorities(loadedPriorities);
        setTechnicians(loadedTechnicians.filter((user) => user.backendRol === "TECNICO" && user.activo));
        setReviews(loadedReviews);
        setEditable(loadedReviews.length === 0);
      })
      .catch((cause) => { if (active) setError(getApiErrorMessage(cause, "No se pudo cargar la revision ML.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [ticket.id]);

  useEffect(() => {
    setCategoryId(ticket.categoriaFinalId ?? "");
    setPriorityId(ticket.prioridadFinalId ?? "");
    setTechnicianId(ticket.tecnicoAsignadoId ?? "");
  }, [ticket.categoriaFinalId, ticket.prioridadFinalId, ticket.tecnicoAsignadoId]);

  const corrected = categoryId !== (ticket.categoriaFinalId ?? "")
    || priorityId !== (ticket.prioridadFinalId ?? "")
    || technicianId !== (ticket.tecnicoAsignadoId ?? "");
  const closed = ticket.estado.trim().toUpperCase() === "CERRADO";
  const selectedTechnicianIsActive = technicians.some((user) => user.id === technicianId);
  const canSubmit = editable && !loading && !error && !saving && Boolean(categoryId && priorityId && technicianId)
    && selectedTechnicianIsActive && !(closed && corrected);
  const latestReview = reviews.at(-1) ?? null;

  const submit = async () => {
    if (!canSubmit) {
      setConfirmationOpen(false);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await reviewTicketMlDecision(ticket.id, { categoryId, priorityId, technicianId });
      onTicketUpdate(updated);
      onReviewSaved();
      notify({ type: "success", title: corrected ? "Correcciones guardadas" : "Valores confirmados", message: `${ticket.codigo} revisado correctamente.` });
      try {
        setReviews(await getTicketMlReviews(ticket.id));
        setEditable(false);
      } catch (cause) {
        setError(getApiErrorMessage(cause, "La revision se guardo, pero no se pudo actualizar el historial de revisiones."));
      }
    } catch (cause) {
      setError(getApiErrorMessage(cause, "No se pudo guardar la revision ML."));
    } finally {
      setSaving(false);
      setConfirmationOpen(false);
    }
  };

  const categoryOptions = categories.map((item) => ({ value: item.id, label: item.label }));
  const priorityOptions = priorities.map((item) => ({ value: item.id, label: item.label }));
  const technicianOptions = technicians.map((item) => ({ value: item.id, label: item.nombre }));

  return createPortal(
    <div className="fixed inset-0 z-[110] flex justify-end bg-slate-950/55" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ml-review-title"
        aria-describedby="ml-review-description"
        className="flex h-dvh w-full min-w-0 max-w-[500px] flex-col bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="ml-review-title" className="text-base font-semibold text-slate-950 sm:text-lg">Revision de decision automatica</h2>
            <p id="ml-review-description" className="mt-1 text-sm leading-5 text-slate-500">Compara la prediccion inicial del modelo con los valores actuales del ticket.</p>
          </div>
          <button ref={closeRef} type="button" aria-label="Cerrar revision ML" className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100" onClick={onClose}><X className="h-5 w-5" /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          {loading ? <p role="status" className="text-sm text-slate-500">Cargando decisiones...</p> : (
            <>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Estado de revision</p>
                {latestReview ? (
                  <p className="mt-1 text-sm text-slate-800">
                    <span className="font-semibold">{latestReview.result === "VALIDADO" ? "Validado" : "Corregido"}</span>
                    {` por ${latestReview.supervisorName} - ${formatDate(latestReview.reviewedAt)}`}
                  </p>
                ) : <p className="mt-1 text-sm text-slate-600">Pendiente de revision</p>}
              </div>

              <DecisionField title="Categoria" original={ticket.categoriaPredicha} current={ticket.categoriaFinal} different={ticket.categoriaPredichaId !== ticket.categoriaFinalId} label="Categoria final">
                {editable ? <SearchableSelect value={categoryId} options={categoryOptions} onChange={setCategoryId} disabled={closed || saving} placeholder="Seleccionar categoria" searchPlaceholder="Buscar categoria..." ariaLabel="Categoria final" /> : null}
              </DecisionField>
              <DecisionField title="Prioridad" original={ticket.prioridadSugerida} current={ticket.prioridadFinal} different={ticket.prioridadSugeridaId !== ticket.prioridadFinalId} label="Prioridad final">
                {editable ? <SearchableSelect value={priorityId} options={priorityOptions} onChange={setPriorityId} disabled={closed || saving} placeholder="Seleccionar prioridad" searchPlaceholder="Buscar prioridad..." ariaLabel="Prioridad final" /> : null}
              </DecisionField>
              <DecisionField title="Asignacion" original={ticket.tecnicoSugerido} current={ticket.tecnico} different={ticket.tecnicoSugeridoId !== ticket.tecnicoAsignadoId} label="Tecnico asignado">
                {editable ? <SearchableSelect value={technicianId} options={technicianOptions} onChange={setTechnicianId} disabled={closed || saving} placeholder="Seleccionar tecnico activo" searchPlaceholder="Buscar tecnico..." ariaLabel="Tecnico asignado" /> : null}
              </DecisionField>
              {editable && technicianId && !selectedTechnicianIsActive ? <p className="text-sm text-amber-800">El tecnico actual ya no esta activo. Selecciona otro tecnico para continuar.</p> : null}
              {reviews.length > 0 ? (
                <section aria-labelledby="ml-review-history-title" className="border-t border-slate-200 pt-4">
                  <h3 id="ml-review-history-title" className="text-sm font-semibold text-slate-900">Historial de revisiones</h3>
                  <ol aria-labelledby="ml-review-history-title" tabIndex={0} className="focus-ring mt-3 max-h-64 space-y-3 overflow-y-auto overscroll-contain pr-2">
                    {[...reviews].reverse().map((review) => (
                      <li key={review.id} className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold text-slate-900">{review.result === "VALIDADO" ? "Validado" : "Corregido"}</span>
                          <time dateTime={review.reviewedAt}>{formatDate(review.reviewedAt)}</time>
                        </div>
                        <p className="mt-1">{review.supervisorName}</p>
                        {review.result === "VALIDADO" ? <p className="mt-1">Sin cambios</p> : (
                          <div className="mt-1 space-y-1">
                            <ReviewChange label="Categoria" beforeId={review.categoryBeforeId} afterId={review.categoryAfterId} before={review.categoryBeforeName} after={review.categoryAfterName} />
                            <ReviewChange label="Prioridad" beforeId={review.priorityBeforeId} afterId={review.priorityAfterId} before={review.priorityBeforeName} after={review.priorityAfterName} />
                            <ReviewChange label="Tecnico" beforeId={review.technicianBeforeId} afterId={review.technicianAfterId} before={review.technicianBeforeName} after={review.technicianAfterName} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
              {error ? <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
            </>
          )}
        </div>

        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={onClose}>Cerrar</Button>
          {!loading && !editable && latestReview ? (
            <Button type="button" className="w-full sm:w-auto" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditable(true)}>Editar decision</Button>
          ) : null}
          {editable ? (
            <Button type="button" className="w-full sm:w-auto" icon={corrected ? <Save className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} loading={saving} disabled={!canSubmit} onClick={() => { if (corrected) void submit(); else setConfirmationOpen(true); }}>
              {corrected ? "Guardar correcciones" : "Validar decision"}
            </Button>
          ) : null}
        </footer>
      </aside>
      <ConfirmDialog
        open={confirmationOpen}
        title="Validar decisión automática"
        message={`¿Estás seguro de validar la decisión del ticket ${ticket.codigo}? Se registrarán los valores finales actuales sin cambios en el historial de revisiones.`}
        confirmText="Sí, validar decisión"
        loading={saving}
        aboveDrawer
        onCancel={() => { if (!saving) setConfirmationOpen(false); }}
        onConfirm={() => void submit()}
      />
    </div>,
    document.body,
  );
}

function DecisionField({ title, original, current, different, label, children }: {
  title: string;
  original: string | null;
  current: string | null;
  different: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 border-b border-slate-100 pb-5 last:border-0">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
        {different ? <Badge tone="amber">Distinto de ML</Badge> : null}
      </div>
      <div className="mb-3 grid min-w-0 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
        <div className="min-w-0"><p className="text-xs font-medium text-slate-500">Prediccion original ML</p><p className="mt-1 break-words text-sm font-semibold text-slate-900">{original || "Sin prediccion"}</p></div>
        <div className="min-w-0"><p className="text-xs font-medium text-slate-500">Valor final actual</p><p className="mt-1 break-words text-sm font-semibold text-slate-900">{current || "Sin definir"}</p></div>
      </div>
      {children ? <><label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>{children}</> : null}
    </section>
  );
}

function ReviewChange({ label, beforeId, afterId, before, after }: {
  label: string; beforeId: string | null; afterId: string; before: string | null; after: string;
}) {
  return beforeId !== afterId ? <p><span className="font-medium">{label}:</span> {before ?? "Sin definir"} a {after}</p> : null;
}
