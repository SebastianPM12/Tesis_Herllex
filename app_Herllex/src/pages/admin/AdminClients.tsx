import { Plus, Search } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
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
import { createClient, getClients } from "../../services/api";
import type { Client } from "../../types/client";

export default function AdminClients() {
  const { notify } = useToast();
  const [clients, setClients] = useState<Client[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ nombre: "", empresa: "", correo: "", sistemas: "Sistema Automotriz" });

  const loadClients = () => {
    setLoading(true);
    setError(false);
    getClients()
      .then(setClients)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadClients();
  }, []);

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();
    return clients.filter((client) => [client.nombre, client.empresa, client.correo].join(" ").toLowerCase().includes(normalized));
  }, [clients, query]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.nombre || !form.empresa || !form.correo) {
      notify({ type: "error", title: "Completa los datos", message: "Nombre, empresa y correo son obligatorios." });
      return;
    }

    setSaving(true);
    const created = await createClient({
      nombre: form.nombre,
      empresa: form.empresa,
      correo: form.correo,
      sistemas: form.sistemas.split(",").map((item) => item.trim()).filter(Boolean),
    });
    setClients((current) => [created, ...current]);
    setSaving(false);
    setOpen(false);
    setForm({ nombre: "", empresa: "", correo: "", sistemas: "Sistema Automotriz" });
    notify({ type: "success", title: "Cliente registrado", message: created.empresa });
  };

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Empresas y contactos con sistemas asociados a Herlles Support."
        action={
          <Button icon={<Plus className="h-4 w-4" />} type="button" onClick={() => setOpen(true)}>
            Nuevo cliente
          </Button>
        }
      />

      <Card>
        <CardHeader title="Directorio de clientes" />
        <CardBody>
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className={`${inputClassName} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar cliente o empresa" />
          </div>
        </CardBody>
        {error ? (
          <div className="p-5 pt-0">
            <ErrorState onRetry={loadClients} />
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5 pt-0">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="No hay clientes" description="Registra un nuevo cliente o ajusta la busqueda." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[820px] divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Nombre</th>
                  <th className="px-5 py-3 font-semibold">Empresa</th>
                  <th className="px-5 py-3 font-semibold">Correo</th>
                  <th className="px-5 py-3 font-semibold">Sistemas asociados</th>
                  <th className="px-5 py-3 font-semibold">Tickets abiertos</th>
                  <th className="px-5 py-3 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((client) => (
                  <tr key={client.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 font-semibold text-slate-950">{client.nombre}</td>
                    <td className="px-5 py-4 text-slate-600">{client.empresa}</td>
                    <td className="px-5 py-4 text-slate-600">{client.correo}</td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        {client.sistemas.map((system) => (
                          <Badge key={system} tone="blue">{system}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{client.ticketsAbiertos}</td>
                    <td className="px-5 py-4">
                      <Badge tone={client.estado === "Activo" ? "green" : client.estado === "En evaluacion" ? "amber" : "slate"}>
                        {client.estado}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={open}
        title="Nuevo cliente"
        description="Registro visual con datos mock."
        onClose={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="client-form" loading={saving}>
              Guardar
            </Button>
          </div>
        }
      >
        <form id="client-form" className="space-y-4" onSubmit={handleCreate}>
          <FormField label="Nombre">
            <input className={inputClassName} value={form.nombre} onChange={(event) => setForm((current) => ({ ...current, nombre: event.target.value }))} />
          </FormField>
          <FormField label="Empresa">
            <input className={inputClassName} value={form.empresa} onChange={(event) => setForm((current) => ({ ...current, empresa: event.target.value }))} />
          </FormField>
          <FormField label="Correo">
            <input className={inputClassName} value={form.correo} onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))} type="email" />
          </FormField>
          <FormField label="Sistemas asociados">
            <input className={inputClassName} value={form.sistemas} onChange={(event) => setForm((current) => ({ ...current, sistemas: event.target.value }))} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

