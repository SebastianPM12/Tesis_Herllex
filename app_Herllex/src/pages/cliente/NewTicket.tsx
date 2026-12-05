import { CheckCircle2, Save } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { AttachmentPicker } from "../../components/tickets/AttachmentPicker";
import { useAuth } from "../../context/AuthContext";
import { createTicket, getApiErrorMessage, getClients, getSystems, uploadTicketAttachments } from "../../services/api";
import type { Client } from "../../types/client";
import type { ManagedSystem } from "../../types/system";
import type { TicketDetail } from "../../types/ticket";

interface FormState {
  clienteId: string;
  sistemaId: string;
  titulo: string;
  descripcion: string;
}

const emptyForm: FormState = { clienteId: "", sistemaId: "", titulo: "", descripcion: "" };

export default function NewTicket() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.rol === "admin";
  const [clients, setClients] = useState<Client[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [systems, setSystems] = useState<ManagedSystem[]>([]);
  const [systemsLoading, setSystemsLoading] = useState(true);
  const [systemsError, setSystemsError] = useState<string | null>(null);
  const systemsRequestId = useRef(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<TicketDetail | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [filesError, setFilesError] = useState<string | null>(null);

  const selectedSystem = useMemo(() => systems.find((system) => system.id === form.sistemaId), [systems, form.sistemaId]);
  const systemOptions = useMemo(() => systems.map((system) => ({ value: system.id, label: system.nombre })), [systems]);
  const clientOptions = useMemo(() => clients.map((client) => ({ value: client.id, label: client.razonSocial ?? client.nombre })), [clients]);

  const loadClients = useCallback(() => {
    setClientsLoading(true);
    setClientsError(null);
    getClients({ activo: true })
      .then(setClients)
      .catch((error) => setClientsError(getApiErrorMessage(error, "No se pudieron cargar los clientes.")))
      .finally(() => setClientsLoading(false));
  }, []);

  useEffect(() => {
    if (isAdmin) loadClients();
  }, [isAdmin, loadClients]);

  const loadSystems = useCallback(() => {
    const requestId = ++systemsRequestId.current;
    setSystemsError(null);
    const clientId = isAdmin ? form.clienteId : user?.clientId;
    if (!clientId) {
      setSystems([]);
      setSystemsLoading(false);
      return;
    }
    setSystemsLoading(true);

    getSystems({ clienteId: clientId, activo: true })
      .then((response) => { if (requestId === systemsRequestId.current) setSystems(response.filter((system) => system.activo)); })
      .catch((error) => { if (requestId === systemsRequestId.current) setSystemsError(getApiErrorMessage(error, "No se pudieron cargar los sistemas.")); })
      .finally(() => { if (requestId === systemsRequestId.current) setSystemsLoading(false); });
  }, [form.clienteId, isAdmin, user?.clientId]);

  useEffect(() => {
    loadSystems();
  }, [loadSystems]);

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (isAdmin && !form.clienteId) nextErrors.clienteId = "Selecciona un cliente";
    if (!form.sistemaId) nextErrors.sistemaId = "Selecciona un sistema";
    if (form.titulo.trim().length < 3) nextErrors.titulo = "Ingresa un titulo de al menos 3 caracteres";
    if (form.descripcion.trim().length < 5) nextErrors.descripcion = "Describe la incidencia con mas detalle";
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
        ...(isAdmin ? { cliente_id: Number(form.clienteId) } : {}),
        sistema_id: Number(form.sistemaId),
        titulo: form.titulo.trim(),
        descripcion: form.descripcion.trim(),
      });
      setCreatedTicket(ticket);
      setForm(emptyForm);
      setConfirmOpen(false);
      if (!isAdmin && files.length > 0) {
        try {
          await uploadTicketAttachments(ticket.id, files);
          setFiles([]);
          setFilesError(null);
        } catch (attachmentError) {
          notify({
            type: "warning",
            title: "Ticket creado sin adjuntos",
            message: getApiErrorMessage(attachmentError, "Puedes cargar las evidencias desde el detalle del ticket."),
          });
          return;
        }
      }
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
            {clientsError ? (
              <ErrorState message={clientsError} onRetry={loadClients} />
            ) : systemsError ? (
              <ErrorState message={systemsError} onRetry={loadSystems} />
            ) : systemsLoading || (isAdmin && clientsLoading) ? (
              <div className="space-y-4">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
                <Skeleton className="h-32" />
              </div>
            ) : !isAdmin && systems.length === 0 ? (
              <EmptyState title="Sin sistemas disponibles" description="No hay sistemas activos disponibles para registrar incidencias." />
            ) : (
              <form className="space-y-5" onSubmit={handleSubmit}>
                {isAdmin ? <FormField label="Cliente" error={errors.clienteId}>
                  <SearchableSelect value={form.clienteId} options={clientOptions} placeholder="Seleccionar cliente" searchPlaceholder="Buscar cliente..." emptyMessage="Sin clientes activos" onChange={(value) => { setForm((current) => ({ ...current, clienteId: value, sistemaId: "" })); setSystems([]); setErrors((current) => ({ ...current, clienteId: "", sistemaId: "" })); }} />
                </FormField> : null}
                <FormField label="Sistema" error={errors.sistemaId} success={selectedSystem ? "Sistema seleccionado" : undefined}>
                  <SearchableSelect
                    value={form.sistemaId}
                    options={systemOptions}
                    placeholder="Seleccionar sistema"
                    searchPlaceholder="Buscar sistema..."
                    emptyMessage="Sin sistemas encontrados"
                    disabled={isAdmin && !form.clienteId}
                    onChange={(value) => {
                      setForm((current) => ({ ...current, sistemaId: value }));
                      setErrors((current) => ({ ...current, sistemaId: "" }));
                    }}
                  />
                </FormField>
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
                    placeholder="Describe que ocurrio, desde cuando sucede y que impacto tiene."
                  />
                </FormField>
                {!isAdmin ? <AttachmentPicker files={files} onChange={setFiles} onError={setFilesError} disabled={loading} /> : null}
                {!isAdmin && filesError ? <p className="text-sm font-medium text-rose-600">{filesError}</p> : null}
                <div className="flex justify-end">
                  <Button icon={<Save className="h-4 w-4" />} type="submit">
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
                  <SummaryItem label="Tecnico" value={createdTicket.tecnico ?? "No asignado"} />
                </div>
                <Button type="button" variant="secondary" onClick={() => navigate(`/${isAdmin ? "admin" : "cliente"}/tickets/${createdTicket.id}`)}>
                  Ver detalle
                </Button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <SummaryItem label="Sistema" value={selectedSystem?.nombre ?? "Sin seleccionar"} />
                <SummaryItem label={isAdmin ? "Cliente" : "Solicitante"} value={isAdmin ? clients.find((client) => client.id === form.clienteId)?.nombre ?? "Sin seleccionar" : user?.nombre ?? "Sesion actual"} />
                <SummaryItem label="Estado inicial" value={<Badge tone="amber">Pendiente</Badge>} />
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="¿Registrar esta incidencia?"
        message="Al registrarla, el equipo de soporte podrá atenderla. Podrás consultar su estado y las respuestas desde Tickets."
        confirmText="Registrar incidencia"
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
