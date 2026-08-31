import { Edit3, Plus, Power, PowerOff, Puzzle, Search } from "lucide-react";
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
import { createModule, getApiErrorMessage, getModules, getSystems, updateModule } from "../../services/api";
import type { ManagedModule, ModuleCreatePayload, ModuleListFilters, ModuleUpdatePayload } from "../../types/module";
import type { ManagedSystem } from "../../types/system";

interface ModuleFormState {
  sistemaId: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
}

const emptyForm: ModuleFormState = {
  sistemaId: "",
  nombre: "",
  descripcion: "",
  activo: true,
};

const pageSize = 10;

function getSystemOptionLabel(system: ManagedSystem) {
  return system.cliente ? `${system.cliente} - ${system.nombre}` : system.nombre;
}

function isModuleActive(module: ManagedModule) {
  return module.activo;
}

function toFormState(module: ManagedModule): ModuleFormState {
  return {
    sistemaId: module.sistemaId,
    nombre: module.nombre,
    descripcion: module.descripcion ?? "",
    activo: isModuleActive(module),
  };
}

export default function AdminModules() {
  const { notify } = useToast();
  const [modules, setModules] = useState<ManagedModule[]>([]);
  const [systems, setSystems] = useState<ManagedSystem[]>([]);
  const [query, setQuery] = useState("");
  const [systemFilter, setSystemFilter] = useState("todos");
  const [statusFilter, setStatusFilter] = useState<"todos" | "activos" | "inactivos">("todos");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ManagedModule | null>(null);
  const [form, setForm] = useState<ModuleFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<ManagedModule | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);

  const loadModules = () => {
    setLoading(true);
    setErrorMessage(null);

    const filters: ModuleListFilters = {};
    if (systemFilter !== "todos") filters.sistemaId = systemFilter;
    if (statusFilter !== "todos") filters.activo = statusFilter === "activos";

    getSystems()
      .then(async (loadedSystems) => {
        setSystems(loadedSystems);
        const loadedModules = await getModules(filters, loadedSystems);
        setModules(loadedModules);
      })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar modulos.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadModules();
  }, [systemFilter, statusFilter]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return modules;
    return modules.filter((module) =>
      [module.nombre, module.descripcion, module.sistema, module.cliente, module.estado, module.id, module.sistemaId]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [modules, query]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedModules = useMemo(() => {
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const matchesCurrentFilters = (module: ManagedModule) => {
    const matchesSystem = systemFilter === "todos" || module.sistemaId === systemFilter;
    const matchesStatus = statusFilter === "todos" || module.activo === (statusFilter === "activos");
    return matchesSystem && matchesStatus;
  };

  const openCreateModal = () => {
    if (systems.length === 0) {
      notify({ type: "error", title: "No hay sistemas", message: "Registra un sistema antes de crear modulos." });
      return;
    }

    setEditingModule(null);
    setForm({ ...emptyForm, sistemaId: systemFilter !== "todos" ? systemFilter : systems[0].id });
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (module: ManagedModule) => {
    setEditingModule(module);
    setForm(toFormState(module));
    setFormErrors({});
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingModule(null);
    setForm(emptyForm);
    setFormErrors({});
  };

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.sistemaId) nextErrors.sistemaId = "Selecciona un sistema";
    if (form.nombre.trim().length < 2) nextErrors.nombre = "Minimo 2 caracteres";
    if (form.nombre.trim().length > 120) nextErrors.nombre = "Maximo 120 caracteres";
    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildCreatePayload = (): ModuleCreatePayload => ({
    nombre: form.nombre.trim(),
    descripcion: form.descripcion.trim() || null,
    activo: form.activo,
  });

  const buildUpdatePayload = (): ModuleUpdatePayload => ({
    sistema_id: Number(form.sistemaId),
    ...buildCreatePayload(),
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateForm()) return;

    try {
      setSaving(true);
      if (editingModule) {
        const updated = await updateModule(editingModule.id, buildUpdatePayload(), systems);
        setModules((current) => current.map((module) => (module.id === updated.id ? updated : module)).filter(matchesCurrentFilters));
        notify({ type: "success", title: "Modulo actualizado", message: updated.nombre });
      } else {
        const created = await createModule(form.sistemaId, buildCreatePayload(), systems);
        setModules((current) => (matchesCurrentFilters(created) ? [created, ...current] : current));
        setPage(1);
        notify({ type: "success", title: "Modulo registrado", message: created.nombre });
      }
      setFormOpen(false);
      setEditingModule(null);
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
    const nextStatus = !statusTarget.activo;

    try {
      setStatusSaving(true);
      const updated = await updateModule(statusTarget.id, { activo: nextStatus }, systems);
      setModules((current) => current.map((module) => (module.id === updated.id ? updated : module)).filter(matchesCurrentFilters));
      notify({
        type: "success",
        title: nextStatus ? "Modulo activado" : "Modulo desactivado",
        message: `${updated.nombre} ahora figura como ${updated.estado}.`,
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
        title="Modulos por sistema"
        description="Organiza los componentes funcionales que ayudan a clasificar cada incidencia."
        action={
          <Button icon={<Plus className="h-4 w-4" />} type="button" onClick={openCreateModal}>
            Nuevo modulo
          </Button>
        }
      />

      <Card>
        <CardHeader title="Directorio de modulos" />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px_180px]">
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
                  placeholder="Modulo, sistema o cliente"
                />
              </div>
            </FormField>
            <FormField label="Sistema">
              <SearchableSelect
                value={systemFilter}
                options={[{ value: "todos", label: "Todos" }, ...systems.map((system) => ({ value: system.id, label: getSystemOptionLabel(system) }))]}
                placeholder="Todos"
                searchPlaceholder="Buscar sistema..."
                emptyMessage="Sin sistemas encontrados"
                onChange={(value) => {
                  setSystemFilter(value);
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
        {errorMessage ? (
          <div className="p-5 pt-0">
            <ErrorState message={errorMessage} onRetry={loadModules} />
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5 pt-0">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="No hay modulos" description="Registra un modulo asociado a un sistema o ajusta los filtros." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] divide-y divide-slate-100 text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Modulo</th>
                  <th className="px-5 py-3 font-semibold">Sistema</th>
                  <th className="px-5 py-3 font-semibold">Cliente</th>
                  <th className="px-5 py-3 font-semibold">Descripcion</th>
                  <th className="px-5 py-3 font-semibold">Estado</th>
                  <th className="px-5 py-3 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedModules.map((module) => {
                  const active = isModuleActive(module);
                  return (
                    <tr key={module.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                            <Puzzle className="h-4 w-4" />
                          </div>
                          <span className="font-semibold text-slate-950">{module.nombre}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-600">{module.sistema}</td>
                      <td className="px-5 py-4 text-slate-600">{module.cliente || "-"}</td>
                      <td className="px-5 py-4 text-slate-600">{module.descripcion || "-"}</td>
                      <td className="px-5 py-4">
                        <Badge tone={active ? "green" : "slate"}>{active ? "Activo" : "Inactivo"}</Badge>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end">
                          <ActionMenu
                            label={`Acciones de ${module.nombre}`}
                            items={[
                              {
                                label: "Editar",
                                icon: <Edit3 className="h-4 w-4" />,
                                onSelect: () => openEditModal(module),
                              },
                              {
                                label: active ? "Desactivar" : "Activar",
                                icon: active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />,
                                tone: active ? "danger" : "default",
                                onSelect: () => setStatusTarget(module),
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
        title={editingModule ? "Editar modulo" : "Nuevo modulo"}
        description="Modulo asociado a un sistema real."
        onClose={closeFormModal}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeFormModal}>
              Cancelar
            </Button>
            <Button type="submit" form="module-form" loading={saving}>
              Guardar
            </Button>
          </div>
        }
      >
        <form id="module-form" className="space-y-4" onSubmit={handleSubmit}>
          <FormField label="Sistema" error={formErrors.sistemaId}>
            <SearchableSelect
              value={form.sistemaId}
              options={systems.map((system) => ({ value: system.id, label: getSystemOptionLabel(system) }))}
              placeholder="Selecciona un sistema"
              searchPlaceholder="Buscar sistema..."
              emptyMessage="Sin sistemas encontrados"
              onChange={(value) => setForm((current) => ({ ...current, sistemaId: value }))}
            />
          </FormField>
          <FormField label="Nombre del modulo" error={formErrors.nombre}>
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
            Modulo activo
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget && isModuleActive(statusTarget) ? "Desactivar modulo" : "Activar modulo"}
        message={
          statusTarget && isModuleActive(statusTarget)
            ? `El modulo ${statusTarget.nombre} quedara inactivo.`
            : `El modulo ${statusTarget?.nombre ?? "seleccionado"} volvera a figurar como activo.`
        }
        confirmText={statusTarget && isModuleActive(statusTarget) ? "Desactivar" : "Activar"}
        loading={statusSaving}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatusChange}
      />
    </div>
  );
}