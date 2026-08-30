import { Bot, CheckCircle2, Save } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { PageHeader } from "../../components/common/PageHeader";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName, textareaClassName } from "../../components/forms/FormField";
import { createTicket } from "../../services/api";
import type { Ticket } from "../../types/ticket";
import { getModulesBySystem, systems } from "../../utils/catalogs";

interface FormState {
  sistema: string;
  modulo: string;
  titulo: string;
  descripcion: string;
}

export default function NewTicket() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [form, setForm] = useState<FormState>({ sistema: "", modulo: "", titulo: "", descripcion: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<Ticket | null>(null);
  const availableModules = useMemo(() => getModulesBySystem(form.sistema), [form.sistema]);

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.sistema) nextErrors.sistema = "Selecciona un sistema";
    if (!form.modulo) nextErrors.modulo = "Selecciona un modulo";
    if (!form.titulo.trim()) nextErrors.titulo = "Ingresa un titulo";
    if (form.descripcion.trim().length < 12) nextErrors.descripcion = "Describe la incidencia con mas detalle";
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
      const ticket = await createTicket(form);
      setCreatedTicket(ticket);
      setConfirmOpen(false);
      notify({ type: "success", title: "Ticket registrado correctamente", message: `Codigo generado: ${ticket.codigo}` });
    } catch (error) {
      notify({ type: "error", title: "No se pudo registrar", message: "La simulacion devolvio un error inesperado." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader title="Crear nuevo ticket" description="Registra una incidencia para que el equipo tecnico pueda clasificarla y atenderla." />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader title="Datos de la incidencia" />
          <CardBody>
            <form className="space-y-5" onSubmit={handleSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Sistema" error={errors.sistema}>
                  <select
                    className={inputClassName}
                    value={form.sistema}
                    onChange={(event) => setForm((current) => ({ ...current, sistema: event.target.value, modulo: "" }))}
                  >
                    <option value="">Seleccionar</option>
                    {systems.map((system) => (
                      <option key={system} value={system}>
                        {system}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Modulo" error={errors.modulo}>
                  <select
                    className={inputClassName}
                    value={form.modulo}
                    onChange={(event) => setForm((current) => ({ ...current, modulo: event.target.value }))}
                  >
                    <option value="">Seleccionar</option>
                    {availableModules.map((module) => (
                      <option key={module} value={module}>
                        {module}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <FormField label="Titulo" error={errors.titulo}>
                <input
                  className={inputClassName}
                  value={form.titulo}
                  onChange={(event) => setForm((current) => ({ ...current, titulo: event.target.value }))}
                  placeholder="Ej. Error al generar factura"
                />
              </FormField>
              <FormField label="Descripcion detallada" error={errors.descripcion}>
                <textarea
                  className={textareaClassName}
                  value={form.descripcion}
                  onChange={(event) => setForm((current) => ({ ...current, descripcion: event.target.value }))}
                  placeholder="Describe que ocurrio, desde cuando sucede y que usuario o modulo esta afectado."
                />
              </FormField>
              <div className="flex justify-end">
                <Button icon={<Save className="h-4 w-4" />} type="submit">
                  Registrar incidencia
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Clasificacion automatica sugerida" description="Datos mock preparados para reemplazarse por un modulo inteligente." />
            <CardBody>
              {createdTicket ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                    <CheckCircle2 className="h-5 w-5" />
                    <div>
                      <p className="font-semibold">Ticket registrado correctamente</p>
                      <p className="text-sm opacity-80">{createdTicket.codigo}</p>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 p-4">
                      <p className="text-sm text-slate-500">Categoria</p>
                      <p className="mt-1 font-semibold text-slate-950">{createdTicket.categoriaPredicha}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4">
                      <p className="text-sm text-slate-500">Prioridad sugerida</p>
                      <p className="mt-1 font-semibold text-slate-950">{createdTicket.prioridadSugerida}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4">
                      <p className="text-sm text-slate-500">Area sugerida</p>
                      <p className="mt-1 font-semibold text-slate-950">{createdTicket.areaSugerida}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4">
                      <p className="text-sm text-slate-500">Confianza</p>
                      <p className="mt-1 font-semibold text-slate-950">{createdTicket.confianzaClasificacion}%</p>
                    </div>
                  </div>
                  <Button type="button" variant="secondary" onClick={() => navigate(`/cliente/tickets/${createdTicket.id}`)}>
                    Ver detalle
                  </Button>
                </div>
              ) : (
                <div className="flex min-h-64 flex-col justify-center rounded-lg border border-slate-200 bg-slate-50 p-5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                    <Bot className="h-6 w-6" />
                  </div>
                  <p className="mt-4 font-semibold text-slate-950">Resultado simulado</p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Al registrar la incidencia se mostrara una clasificacion mock con categoria, prioridad y area sugerida.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Badge tone="rose">Error</Badge>
                    <Badge tone="amber">Alta</Badge>
                    <Badge tone="blue">Backend</Badge>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Registrar incidencia"
        message="Se generara un ticket con datos mock y una clasificacion automatica sugerida."
        confirmText="Registrar"
        loading={loading}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
