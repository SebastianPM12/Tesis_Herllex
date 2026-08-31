import { CheckCircle2, Save } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { SearchableSelect } from "../../components/common/SearchableSelect";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName, textareaClassName } from "../../components/forms/FormField";
import { useAuth } from "../../context/AuthContext";
import { createTicket, getApiErrorMessage, getModulesBySystem, getSystems } from "../../services/api";
import type { ManagedModule } from "../../types/module";
import type { ManagedSystem } from "../../types/system";
import type { TicketDetail } from "../../types/ticket";

interface FormState {
  sistemaId: string;
  moduloId: string;
  titulo: string;
  descripcion: string;
}

const emptyForm: FormState = { sistemaId: "", moduloId: "", titulo: "", descripcion: "" };

export default function NewTicket() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [systems, setSystems] = useState<ManagedSystem[]>([]);
  const [modules, setModules] = useState<ManagedModule[]>([]);
  const [systemsLoading, setSystemsLoading] = useState(true);
  const [modulesLoading, setModulesLoading] = useState(false);
  const [systemsError, setSystemsError] = useState<string | null>(null);
  const [modulesError, setModulesError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<TicketDetail | null>(null);

  const selectedSystem = useMemo(() => systems.find((system) => system.id === form.sistemaId), [systems, form.sistemaId]);
  const selectedModule = useMemo(() => modules.find((module) => module.id === form.moduloId), [modules, form.moduloId]);
  const systemOptions = useMemo(() => systems.map((system) => ({ value: system.id, label: system.nombre, description: system.cliente ?? undefined })), [systems]);
  const moduleOptions = useMemo(() => modules.map((module) => ({ value: module.id, label: module.nombre, description: module.descripcion ?? undefined })), [modules]);

  const loadSystems = useCallback(() => {
    setSystemsLoading(true);
    setSystemsError(null);

    getSystems({ clienteId: user?.clientId, activo: true })
      .then((response) => setSystems(response.filter((system) => system.activo)))
      .catch((error) => setSystemsError(getApiErrorMessage(error, "No se pudieron cargar los sistemas.")))
      .finally(() => setSystemsLoading(false));
  }, [user?.clientId]);

  useEffect(() => {
    loadSystems();
  }, [loadSystems]);

  useEffect(() => {
    if (!form.sistemaId) {
      setModules([]);
      setModulesError(null);
      setModulesLoading(false);
      return;
    }

    let active = true;
    setModules([]);
    setModulesLoading(true);
    setModulesError(null);

    getModulesBySystem(form.sistemaId, selectedSystem)
      .then((response) => {
        if (!active) return;
        setModules(response.filter((module) => module.activo));
      })
      .catch((error) => {
        if (!active) return;
        setModulesError(getApiErrorMessage(error, "No se pudieron cargar los modulos del sistema."));
      })
      .finally(() => {
        if (active) setModulesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form.sistemaId, selectedSystem]);

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.sistemaId) nextErrors.sistemaId = "Selecciona un sistema";
    if (!form.moduloId) nextErrors.moduloId = "Selecciona un modulo";
    if (form.titulo.trim().length < 3) nextErrors.titulo = "Ingresa un titulo de al menos 3 caracteres";
    if (form.descripcion.trim().length < 5) nextErrors.descripcion = "Describe la incidencia con mas detalle";
    if (form.moduloId && !modules.some((module) => module.id === form.moduloId)) nextErrors.moduloId = "Selecciona un modulo valido";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (validate()) setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    try {
      setLoading(true);
      const ticket = await createTicket({
        sistema_id: Number(form.sistemaId),
        modulo_id: Number(form.moduloId),
        titulo: form.titulo.trim(),
        descripcion: form.descripcion.trim(),
      });
      setCreatedTicket(ticket);
      setForm(emptyForm);
      setModules([]);
      setConfirmOpen(false);
      notify({ type: "success", title: "Ticket registrado correctamente", message: `Codigo generado: ${ticket.codigo}` });
    } catch (error) {
      notify({ type: "error", title: "No se pudo registrar", message: getApiErrorMessage(error, "Intenta nuevamente en unos minutos.") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader title="Registrar incidencia" description="Describe el problema y selecciona el sistema afectado para iniciar la atencion." />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader title="Datos de la incidencia" />
          <CardBody>
            {systemsError ? (
              <ErrorState message={systemsError} onRetry={loadSystems} />
            ) : systemsLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
                <Skeleton className="h-32" />
              </div>
            ) : systems.length === 0 ? (
              <EmptyState title="Sin sistemas disponibles" description="No hay sistemas activos disponibles para registrar incidencias." />
            ) : (
              <form className="space-y-5" onSubmit={handleSubmit}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Sistema" error={errors.sistemaId} success={selectedSystem ? "Sistema seleccionado" : undefined}>
                    <SearchableSelect
                      value={form.sistemaId}
                      options={systemOptions}
                      placeholder="Seleccionar sistema"
                      searchPlaceholder="Buscar sistema..."
                      emptyMessage="Sin sistemas encontrados"
                      onChange={(value) => {
                        setForm((current) => ({ ...current, sistemaId: value, moduloId: "" }));
                        setErrors((current) => ({ ...current, sistemaId: "", moduloId: "" }));
                      }}
                    />
                  </FormField>
                  <FormField label="Modulo" error={errors.moduloId || modulesError || undefined} success={selectedModule ? "Modulo asociado" : undefined}>
                    <SearchableSelect
                      value={form.moduloId}
                      options={moduleOptions}
                      placeholder={modulesLoading ? "Cargando modulos" : form.sistemaId ? "Seleccionar modulo" : "Selecciona un sistema primero"}
                      searchPlaceholder="Buscar modulo..."
                      emptyMessage="Sin modulos encontrados"
                      disabled={!form.sistemaId || modulesLoading || Boolean(modulesError)}
                      onChange={(value) => {
                        setForm((current) => ({ ...current, moduloId: value }));
                        setErrors((current) => ({ ...current, moduloId: "" }));
                      }}
                    />
                  </FormField>
                </div>
                <FormField label="Titulo" error={errors.titulo} success={form.titulo.trim().length >= 3 ? "Titulo valido" : undefined}>
                  <input
                    className={inputClassName}
                    value={form.titulo}
                    onChange={(event) => {
                      setForm((current) => ({ ...current, titulo: event.target.value }));
                      setErrors((current) => ({ ...current, titulo: "" }));
                    }}
                    placeholder="Ej. Error al generar factura"
                  />
                </FormField>
                <FormField label="Descripcion detallada" error={errors.descripcion} success={form.descripcion.trim().length >= 5 ? "Descripcion suficiente" : undefined}>
                  <textarea
                    className={textareaClassName}
                    value={form.descripcion}
                    onChange={(event) => {
                      setForm((current) => ({ ...current, descripcion: event.target.value }));
                      setErrors((current) => ({ ...current, descripcion: "" }));
                    }}
                    placeholder="Describe que ocurrio, desde cuando sucede y que usuario o modulo esta afectado."
                  />
                </FormField>
                <div className="flex justify-end">
                  <Button icon={<Save className="h-4 w-4" />} type="submit" disabled={modulesLoading || Boolean(modulesError)}>
                    Registrar incidencia
                  </Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Resumen" />
          <CardBody>
            {createdTicket ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                  <CheckCircle2 className="h-5 w-5" />
                  <div>
                    <p className="font-semibold">Ticket registrado correctamente</p>
                    <p className="text-sm opacity-80">{createdTicket.codigo}</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SummaryItem label="Estado" value={<Badge tone="amber">{createdTicket.estado}</Badge>} />
                  <SummaryItem label="Sistema" value={createdTicket.sistema} />
                  <SummaryItem label="Modulo" value={createdTicket.modulo ?? "Sin modulo"} />
                  <SummaryItem label="Tecnico" value={createdTicket.tecnico ?? "No asignado"} />
                </div>
                <Button type="button" variant="secondary" onClick={() => navigate(`/cliente/tickets/${createdTicket.id}`)}>
                  Ver detalle
                </Button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <SummaryItem label="Sistema" value={selectedSystem?.nombre ?? "Sin seleccionar"} />
                <SummaryItem label="Modulo" value={selectedModule?.nombre ?? "Sin seleccionar"} />
                <SummaryItem label="Solicitante" value={user?.nombre ?? "Sesion actual"} />
                <SummaryItem label="Estado inicial" value={<Badge tone="amber">Pendiente</Badge>} />
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Registrar incidencia"
        message="Se registrara el ticket con el sistema, modulo, titulo y descripcion ingresados."
        confirmText="Registrar"
        loading={loading}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <div className="mt-1 text-sm font-semibold text-slate-950">{value}</div>
    </div>
  );
}