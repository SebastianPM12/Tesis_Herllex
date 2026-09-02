import { Building2, Edit3, Plus, Power, PowerOff, Search } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ActionMenu } from "../../components/common/ActionMenu";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { SearchableSelect } from "../../components/common/SearchableSelect";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { createClient, getApiErrorMessage, getClients, updateClient } from "../../services/api";
import type { Client, ClientCreatePayload, ClientListFilters, ClientUpdatePayload } from "../../types/client";

interface ClientFormState {
  razonSocial: string;
  ruc: string;
  correo: string;
  telefono: string;
  direccion: string;
  activo: boolean;
}

const emptyForm: ClientFormState = {
  razonSocial: "",
  ruc: "",
  correo: "",
  telefono: "",
  direccion: "",
  activo: true,
};

const pageSize = 10;

function toFormState(client: Client): ClientFormState {
  return {
    razonSocial: client.razonSocial ?? client.empresa,
    ruc: client.ruc ?? "",
    correo: client.correo ?? "",
    telefono: client.telefono ?? "",
    direccion: client.direccion ?? "",
    activo: client.activo ?? client.estado !== "Inactivo",
  };
}

function formatDate(value?: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function AdminClients() {
  const { notify } = useToast();
  const [clients, setClients] = useState<Client[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | "activos" | "inactivos">("todos");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [form, setForm] = useState<ClientFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Client | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);

  const loadClients = () => {
    setLoading(true);
    setErrorMessage(null);
    const filters: ClientListFilters = {};
    if (statusFilter !== "todos") filters.activo = statusFilter === "activos";

    getClients(filters)
      .then(setClients)
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar clientes.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadClients();
  }, [statusFilter]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return clients;
    return clients.filter((client) =>
      [client.razonSocial, client.empresa, client.ruc, client.correo, client.telefono, client.direccion, client.estado]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [clients, query]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedClients = useMemo(() => {
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const openCreateModal = () => {
    setEditingClient(null);
    setForm(emptyForm);
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setForm(toFormState(client));
    setFormErrors({});
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingClient(null);
    setForm(emptyForm);
    setFormErrors({});
  };

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    if (form.razonSocial.trim().length < 2) nextErrors.razonSocial = "Minimo 2 caracteres";
    if (!form.ruc.trim()) nextErrors.ruc = "Ingresa el RUC";
    else if (form.ruc.trim().length < 8) nextErrors.ruc = "Minimo 8 caracteres";
    else if (form.ruc.trim().length > 20) nextErrors.ruc = "Maximo 20 caracteres";
    if (form.correo.trim() && !/^\S+@\S+\.\S+$/.test(form.correo.trim())) nextErrors.correo = "Ingresa un correo valido";
    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildPayload = (): ClientCreatePayload => ({
    razon_social: form.razonSocial.trim(),
    ruc: form.ruc.trim(),
    correo: form.correo.trim() || null,
    telefono: form.telefono.trim() || null,
    direccion: form.direccion.trim() || null,
    activo: form.activo,
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateForm()) return;

    try {
      setSaving(true);
      if (editingClient) {
        const payload: ClientUpdatePayload = buildPayload();
        const updated = await updateClient(editingClient.id, payload);
        setClients((current) => current.map((client) => (client.id === updated.id ? updated : client)));
        notify({ type: "success", title: "Cliente actualizado", message: updated.empresa });
      } else {
        const created = await createClient(buildPayload());
        setClients((current) => [created, ...current]);
        setPage(1);
        notify({ type: "success", title: "Cliente registrado", message: created.empresa });
      }
      closeFormModal();
    } catch (error) {
      notify({ type: "error", title: "No se pudo guardar", message: getApiErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async () => {
    if (!statusTarget) return;
    const active = statusTarget.activo ?? statusTarget.estado !== "Inactivo";
    const nextStatus = !active;

    try {
      setStatusSaving(true);
      const updated = await updateClient(statusTarget.id, { activo: nextStatus });
      setClients((current) => current.map((client) => (client.id === updated.id ? updated : client)));
      notify({
        type: "success",
        title: nextStatus ? "Cliente activado" : "Cliente desactivado",
        message: `${updated.empresa} ahora figura como ${updated.estado}.`,
      });
      setStatusTarget(null);
    } catch (error) {
      notify({ type: "error", title: "No se pudo cambiar el estado", message: getApiErrorMessage(error) });
    } finally {
      setStatusSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Empresas cliente"
        description="Administra empresas registradas y manten sus datos operativos actualizados."
        action={
          <Button icon={<Plus className="h-4 w-4" />} type="button" onClick={openCreateModal}>
            Nuevo cliente
          </Button>
        }
      />

      <Card>
        <CardHeader title="Directorio de clientes" />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px]">
            <FormField label="Buscar">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className={`${inputClassName} pl-9`}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Razon social, RUC o correo"
                />
              </div>
            </FormField>
            <FormField label="Estado">
              <SearchableSelect
                value={statusFilter}
                options={[
                  { value: "todos", label: "Todos" },
                  { value: "activos", label: "Activos" },
                  { value: "inactivos", label: "Inactivos" },
                ]}
                placeholder="Todos"
                searchPlaceholder="Buscar estado..."
                onChange={(value) => {
                  setStatusFilter(value as typeof statusFilter);
                  setPage(1);
                }}
              />
            </FormField>
          </div>
        </CardBody>
        {errorMessage ? (
          <div className="p-5 pt-0">
            <ErrorState message={errorMessage} onRetry={loadClients} />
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
          <>
            <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] divide-y divide-slate-100 text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Razon social</th>
                  <th className="px-5 py-3 font-semibold">RUC</th>
                  <th className="px-5 py-3 font-semibold">Correo</th>
                  <th className="px-5 py-3 font-semibold">Telefono</th>
                  <th className="px-5 py-3 font-semibold">Direccion</th>
                  <th className="px-5 py-3 font-semibold">Estado</th>
                  <th className="px-5 py-3 font-semibold">Creacion</th>
                  <th className="px-5 py-3 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedClients.map((client) => {
                  const active = client.activo ?? client.estado !== "Inactivo";
                  return (
                    <tr key={client.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <span className="font-semibold text-slate-950">{client.razonSocial ?? client.empresa}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-600">{client.ruc ?? "-"}</td>
                      <td className="px-5 py-4 text-slate-600">{client.correo || "-"}</td>
                      <td className="px-5 py-4 text-slate-600">{client.telefono || "-"}</td>
                      <td className="px-5 py-4 text-slate-600">{client.direccion || "-"}</td>
                      <td className="px-5 py-4">
                        <Badge tone={active ? "green" : "slate"}>{active ? "Activo" : "Inactivo"}</Badge>
                      </td>
                      <td className="px-5 py-4 text-slate-600">{formatDate(client.fechaCreacion)}</td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end">
                          <ActionMenu
                            label={`Acciones de ${client.empresa}`}
                            items={[
                              {
                                label: "Editar",
                                icon: <Edit3 className="h-4 w-4" />,
                                onSelect: () => openEditModal(client),
                              },
                              {
                                label: active ? "Desactivar" : "Activar",
                                icon: active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />,
                                tone: active ? "danger" : "default",
                                onSelect: () => setStatusTarget(client),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={formOpen}
        title={editingClient ? "Editar cliente" : "Nuevo cliente"}
        description="Gestion de empresas cliente registrada directamente en el backend."
        onClose={closeFormModal}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeFormModal}>
              Cancelar
            </Button>
            <Button type="submit" form="client-form" loading={saving}>
              Guardar
            </Button>
          </div>
        }
      >
        <form id="client-form" className="space-y-4" onSubmit={handleSubmit}>
          <FormField label="Razon social" error={formErrors.razonSocial}>
            <input
              className={inputClassName}
              value={form.razonSocial}
              onChange={(event) => setForm((current) => ({ ...current, razonSocial: event.target.value }))}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="RUC *" error={formErrors.ruc}>
              <input className={inputClassName} value={form.ruc} minLength={8} maxLength={20} required onChange={(event) => setForm((current) => ({ ...current, ruc: event.target.value }))} />
            </FormField>
            <FormField label="Correo" error={formErrors.correo}>
              <input
                className={inputClassName}
                type="email"
                value={form.correo}
                onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))}
              />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Telefono">
              <input className={inputClassName} value={form.telefono} onChange={(event) => setForm((current) => ({ ...current, telefono: event.target.value }))} />
            </FormField>
            <FormField label="Direccion">
              <input className={inputClassName} value={form.direccion} onChange={(event) => setForm((current) => ({ ...current, direccion: event.target.value }))} />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              checked={form.activo}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              type="checkbox"
              onChange={(event) => setForm((current) => ({ ...current, activo: event.target.checked }))}
            />
            Cliente activo
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget && (statusTarget.activo ?? statusTarget.estado !== "Inactivo") ? "Desactivar cliente" : "Activar cliente"}
        message={
          statusTarget && (statusTarget.activo ?? statusTarget.estado !== "Inactivo")
            ? `El cliente ${statusTarget.empresa} quedara inactivo para nuevas operaciones administrativas.`
            : `El cliente ${statusTarget?.empresa ?? "seleccionado"} volvera a figurar como activo.`
        }
        confirmText={statusTarget && (statusTarget.activo ?? statusTarget.estado !== "Inactivo") ? "Desactivar" : "Activar"}
        loading={statusSaving}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatusChange}
      />
    </div>
  );
}
