import { Plus, ServerCog } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { createSystem, getSystems } from "../../services/api";
import type { ManagedSystem } from "../../types/system";

export default function AdminSystems() {
  const { notify } = useToast();
  const [systems, setSystems] = useState<ManagedSystem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ nombre: "", cliente: "", modulos: "Inicio de sesion, Facturacion" });

  const loadSystems = () => {
    setLoading(true);
    setError(false);
    getSystems()
      .then(setSystems)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSystems();
  }, []);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.nombre || !form.cliente) {
      notify({ type: "error", title: "Completa los datos", message: "Nombre y cliente son obligatorios." });
      return;
    }

    setSaving(true);
    const created = await createSystem({
      nombre: form.nombre,
      cliente: form.cliente,
      modulos: form.modulos.split(",").map((item) => item.trim()).filter(Boolean),
    });
    setSystems((current) => [created, ...current]);
    setSaving(false);
    setOpen(false);
    setForm({ nombre: "", cliente: "", modulos: "Inicio de sesion, Facturacion" });
    notify({ type: "success", title: "Sistema registrado", message: created.nombre });
  };

  return (
    <div>
      <PageHeader
        title="Sistemas"
        description="Aplicaciones mantenidas por Herlles y modulos asociados a cada cliente."
        action={
          <Button icon={<Plus className="h-4 w-4" />} type="button" onClick={() => setOpen(true)}>
            Nuevo sistema
          </Button>
        }
      />

      {error ? (
        <ErrorState onRetry={loadSystems} />
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-56" />
          ))}
        </div>
      ) : systems.length === 0 ? (
        <EmptyState title="No hay sistemas registrados" description="Agrega un sistema para comenzar a asociar incidencias." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {systems.map((system) => (
            <Card key={system.id}>
              <CardBody>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                      <ServerCog className="h-5 w-5" />
                    </div>
                    <h2 className="mt-4 text-lg font-semibold text-slate-950">{system.nombre}</h2>
                    <p className="mt-1 text-sm text-slate-500">{system.cliente}</p>
                  </div>
                  <Badge tone={system.estado === "Operativo" ? "green" : system.estado === "Mantenimiento" ? "amber" : "blue"}>
                    {system.estado}
                  </Badge>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {system.modulos.map((module) => (
                    <Badge key={module} tone="slate">
                      {module}
                    </Badge>
                  ))}
                </div>
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Numero de incidencias</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{system.incidencias}</p>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Nuevo sistema"
        description="Alta visual preparada para integrarse posteriormente al backend."
        onClose={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button form="system-form" type="submit" loading={saving}>
              Guardar
            </Button>
          </div>
        }
      >
        <form id="system-form" className="space-y-4" onSubmit={handleCreate}>
          <FormField label="Nombre del sistema">
            <input className={inputClassName} value={form.nombre} onChange={(event) => setForm((current) => ({ ...current, nombre: event.target.value }))} />
          </FormField>
          <FormField label="Cliente">
            <input className={inputClassName} value={form.cliente} onChange={(event) => setForm((current) => ({ ...current, cliente: event.target.value }))} />
          </FormField>
          <FormField label="Modulos">
            <input className={inputClassName} value={form.modulos} onChange={(event) => setForm((current) => ({ ...current, modulos: event.target.value }))} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

