import { Edit3, Link2, Plus, Power, PowerOff, Search, ServerCog } from "lucide-react";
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
import { FormField, inputClassName, textareaClassName } from "../../components/forms/FormField";
import {
  createClientSystemAssociation,
  createSystem,
  getApiErrorMessage,
  getClients,
  getSystems,
  updateClientSystemAssociation,
  updateSystem,
} from "../../services/api";
import type { Client } from "../../types/client";
import type { ManagedSystem, SystemCreatePayload, SystemListFilters, SystemUpdatePayload } from "../../types/system";

interface SystemFormState {
  nombre: string;
  descripcion: string;
  activo: boolean;
}

const emptyForm: SystemFormState = {
  nombre: "",
  descripcion: "",
  activo: true,
};

const pageSize = 9;

function isSystemActive(system: ManagedSystem) {
  return system.activo ?? system.estado !== "Inactivo";
}

function toFormState(system: ManagedSystem): SystemFormState {
  return {
    nombre: system.nombre,
    descripcion: system.descripcion ?? "",
    activo: isSystemActive(system),
  };
}

function getClientName(client: Client) {
  return client.razonSocial ?? client.empresa ?? client.nombre;
}

function formatDate(value?: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function AdminSystems() {
  const { notify } = useToast();
  const [systems, setSystems] = useState<ManagedSystem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [query, setQuery] = useState("");
  const [clientFilter, setClientFilter] = useState("todos");
  const [statusFilter, setStatusFilter] = useState<"todos" | "activos" | "inactivos">("todos");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingSystem, setEditingSystem] = useState<ManagedSystem | null>(null);
  const [form, setForm] = useState<SystemFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<ManagedSystem | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const [associationTarget, setAssociationTarget] = useState<ManagedSystem | null>(null);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [associationSaving, setAssociationSaving] = useState(false);

  const loadSystems = async () => {
    setLoading(true);
    setErrorMessage(null);

    const filters: SystemListFilters = {};
    if (statusFilter !== "todos") filters.activo = statusFilter === "activos";

    try {
      const [loadedClients, loadedSystems] = await Promise.all([getClients(), getSystems(filters)]);
      setClients(loadedClients);
      setSystems(loadedSystems);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "No se pudo cargar sistemas."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSystems();
  }, [clientFilter, statusFilter]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const byClient = clientFilter === "todos"
      ? systems
      : systems.filter((system) => system.clientes.some((client) => client.clientId === clientFilter && client.active));
    if (!normalized) return byClient;
    return byClient.filter((system) =>
      [system.nombre, system.descripcion, system.estado, system.id, ...system.clientes.map((client) => client.client)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [systems, query, clientFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedSystems = useMemo(() => {
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const openCreateModal = () => {
    setEditingSystem(null);
    setForm(emptyForm);
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (system: ManagedSystem) => {
    setEditingSystem(system);
    setForm(toFormState(system));
    setFormErrors({});
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingSystem(null);
    setForm(emptyForm);
    setFormErrors({});
  };

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    if (form.nombre.trim().length < 2) nextErrors.nombre = "Minimo 2 caracteres";
    if (form.nombre.trim().length > 140) nextErrors.nombre = "Maximo 140 caracteres";
    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildPayload = (): SystemCreatePayload => ({
    nombre: form.nombre.trim(),
    descripcion: form.descripcion.trim() || null,
    activo: form.activo,
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateForm()) return;

    try {
      setSaving(true);
      if (editingSystem) {
        const payload: SystemUpdatePayload = buildPayload();
        const updated = await updateSystem(editingSystem.id, payload);
        notify({ type: "success", title: "Sistema actualizado", message: updated.nombre });
      } else {
        const created = await createSystem(buildPayload());
        setPage(1);
        notify({ type: "success", title: "Sistema registrado", message: created.nombre });
      }
      await loadSystems();
      setFormOpen(false);
      setEditingSystem(null);
      setForm(emptyForm);
      setFormErrors({});
    } catch (error) {
      notify({ type: "error", title: "No se pudo guardar", message: getApiErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async () => {
    if (!statusTarget) return;
    const active = isSystemActive(statusTarget);
    const nextStatus = !active;

    try {
      setStatusSaving(true);
      const updated = await updateSystem(statusTarget.id, { activo: nextStatus });
      await loadSystems();
      notify({
        type: "success",
        title: nextStatus ? "Sistema activado" : "Sistema desactivado",
        message: `${updated.nombre} ahora figura como ${updated.estado}.`,
      });
      setStatusTarget(null);
    } catch (error) {
      notify({ type: "error", title: "No se pudo cambiar el estado", message: getApiErrorMessage(error) });
    } finally {
      setStatusSaving(false);
    }
  };

  const openAssociations = (system: ManagedSystem) => {
    setAssociationTarget(system);
    setSelectedClientIds(system.clientes.filter((client) => client.active).map((client) => client.clientId));
  };

  const toggleClientSelection = (clientId: string) => {
    setSelectedClientIds((current) =>
      current.includes(clientId) ? current.filter((id) => id !== clientId) : [...current, clientId],
    );
  };

  const saveAssociations = async () => {
    if (!associationTarget) return;
    const existingByClient = new Map(associationTarget.clientes.map((item) => [item.clientId, item]));

    try {
      setAssociationSaving(true);
      await Promise.all(
        clients.map((client) => {
          const shouldBeActive = selectedClientIds.includes(client.id);
          const existing = existingByClient.get(client.id);
          if (!existing && shouldBeActive) {
            return createClientSystemAssociation({
              cliente_id: Number(client.id),
              sistema_id: Number(associationTarget.id),
              activo: true,
            });
          }
          if (existing && existing.active !== shouldBeActive) {
            return updateClientSystemAssociation(existing.associationId, shouldBeActive);
          }
          return Promise.resolve(null);
        }),
      );
      await loadSystems();
      notify({ type: "success", title: "Asociaciones actualizadas", message: associationTarget.nombre });
      setAssociationTarget(null);
      setSelectedClientIds([]);
    } catch (error) {
      notify({ type: "error", title: "No se pudieron guardar las asociaciones", message: getApiErrorMessage(error) });
    } finally {
      setAssociationSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Sistemas"
        description="Administra el catalogo de productos y sus asociaciones con empresas cliente."
        action={
          <Button icon={<Plus className="h-4 w-4" />} type="button" onClick={openCreateModal}>
            Nuevo sistema
          </Button>
        }
      />

      <Card>
        <CardHeader title="Inventario de sistemas" />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px_180px]">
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
                  placeholder="Sistema, cliente o descripcion"
                />
              </div>
            </FormField>
            <FormField label="Cliente">
              <SearchableSelect
                value={clientFilter}
                options={[{ value: "todos", label: "Todos" }, ...clients.map((client) => ({ value: client.id, label: getClientName(client) }))]}
                placeholder="Todos"
                searchPlaceholder="Buscar cliente..."
                emptyMessage="Sin clientes encontrados"
                onChange={(value) => {
                  setClientFilter(value);
                  setPage(1);
                }}
              />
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
      </Card>

      {errorMessage ? (
        <ErrorState message={errorMessage} onRetry={loadSystems} />
      ) : loading ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-64" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No hay sistemas" description="Registra un sistema asociado a un cliente o ajusta los filtros." />
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {paginatedSystems.map((system) => {
              const active = isSystemActive(system);
              return (
                <Card key={system.id}>
                  <CardBody>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex h-11 w-11 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                          <ServerCog className="h-5 w-5" />
                        </div>
                        <h2 className="mt-4 break-words text-lg font-semibold text-slate-950">{system.nombre}</h2>
                        <p className="mt-1 break-words text-sm text-slate-500">
                          {system.clientes.filter((client) => client.active).map((client) => client.client).join(", ") || "Sin clientes asociados"}
                        </p>
                      </div>
                      <Badge tone={active ? "green" : "slate"}>{active ? "Activo" : "Inactivo"}</Badge>
                    </div>

                    <p className="mt-5 min-h-12 text-sm leading-6 text-slate-600">{system.descripcion || "Sin descripcion"}</p>

                    <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">Clientes asociados</span>
                        <span className="font-medium text-slate-900">{system.clientes.filter((client) => client.active).length}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">Creacion</span>
                        <span className="text-right font-medium text-slate-900">{formatDate(system.fechaCreacion)}</span>
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <ActionMenu
                        label={`Acciones de ${system.nombre}`}
                        items={[
                          {
                            label: "Editar",
                            icon: <Edit3 className="h-4 w-4" />,
                            onSelect: () => openEditModal(system),
                          },
                          {
                            label: "Gestionar clientes",
                            icon: <Link2 className="h-4 w-4" />,
                            onSelect: () => openAssociations(system),
                          },
                          {
                            label: active ? "Desactivar" : "Activar",
                            icon: active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />,
                            tone: active ? "danger" : "default",
                            onSelect: () => setStatusTarget(system),
                          },
                        ]}
                      />
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>
          <div className="mt-4 rounded-lg border border-slate-200 bg-white shadow-soft">
            <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
          </div>
        </>
      )}

      <Modal
        open={formOpen}
        title={editingSystem ? "Editar sistema" : "Nuevo sistema"}
        description="Producto de software disponible para asociar a una o varias empresas."
        onClose={closeFormModal}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeFormModal}>
              Cancelar
            </Button>
            <Button type="submit" form="system-form" loading={saving}>
              Guardar
            </Button>
          </div>
        }
      >
        <form id="system-form" className="space-y-4" onSubmit={handleSubmit}>
          <FormField label="Nombre del sistema" error={formErrors.nombre}>
            <input className={inputClassName} value={form.nombre} onChange={(event) => setForm((current) => ({ ...current, nombre: event.target.value }))} />
          </FormField>
          <FormField label="Descripcion">
            <textarea
              className={textareaClassName}
              value={form.descripcion}
              onChange={(event) => setForm((current) => ({ ...current, descripcion: event.target.value }))}
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              checked={form.activo}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              type="checkbox"
              onChange={(event) => setForm((current) => ({ ...current, activo: event.target.checked }))}
            />
            Sistema activo
          </label>
        </form>
      </Modal>

      <Modal
        open={Boolean(associationTarget)}
        title="Clientes asociados"
        description={associationTarget ? `Define que empresas pueden utilizar ${associationTarget.nombre}.` : undefined}
        onClose={() => {
          if (!associationSaving) {
            setAssociationTarget(null);
            setSelectedClientIds([]);
          }
        }}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setAssociationTarget(null);
                setSelectedClientIds([]);
              }}
              disabled={associationSaving}
            >
              Cancelar
            </Button>
            <Button type="button" loading={associationSaving} onClick={saveAssociations}>
              Guardar asociaciones
            </Button>
          </div>
        }
      >
        {clients.length === 0 ? (
          <EmptyState title="No hay clientes" description="Registra una empresa antes de crear asociaciones." />
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {clients.map((client) => {
              const clientName = getClientName(client);
              return (
                <label
                  key={client.id}
                  className="flex cursor-pointer items-center gap-3 rounded-md border border-slate-200 px-3 py-3 hover:bg-slate-50"
                >
                  <input
                    checked={selectedClientIds.includes(client.id)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    type="checkbox"
                    onChange={() => toggleClientSelection(client.id)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{clientName}</span>
                    <span className="block text-xs text-slate-500">RUC {client.ruc || "no registrado"}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget && isSystemActive(statusTarget) ? "Desactivar sistema" : "Activar sistema"}
        message={
          statusTarget && isSystemActive(statusTarget)
            ? `El sistema ${statusTarget.nombre} quedara inactivo.`
            : `El sistema ${statusTarget?.nombre ?? "seleccionado"} volvera a figurar como activo.`
        }
        confirmText={statusTarget && isSystemActive(statusTarget) ? "Desactivar" : "Activar"}
        loading={statusSaving}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatusChange}
      />
    </div>
  );
}
