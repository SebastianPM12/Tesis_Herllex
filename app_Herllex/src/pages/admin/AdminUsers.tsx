import { Copy, Edit3, KeyRound, Plus, Power, PowerOff, Search, UserCog } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ActionMenu, type ActionMenuItem } from "../../components/common/ActionMenu";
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
import { useAuth } from "../../context/AuthContext";
import { createUser, getApiErrorMessage, getClients, getUsers, resetUserPassword, updateUser } from "../../services/api";
import type { Client } from "../../types/client";
import type { BackendUserRole, PasswordResetResult, User, UserCreatePayload, UserListFilters, UserUpdatePayload } from "../../types/user";

const roleOptions: Array<{ value: BackendUserRole; label: string }> = [
  { value: "CLIENTE", label: "Cliente" },
  { value: "TECNICO", label: "Tecnico" },
  { value: "ADMINISTRADOR", label: "Administrador" },
];

const roleLabels: Record<BackendUserRole, string> = {
  CLIENTE: "Cliente",
  TECNICO: "Tecnico",
  ADMINISTRADOR: "Administrador",
};

interface UserFormState {
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string;
  rol: BackendUserRole;
  clienteId: string;
  activo: boolean;
  contrasena: string;
}

const emptyForm: UserFormState = {
  nombres: "",
  apellidos: "",
  correo: "",
  telefono: "",
  rol: "TECNICO",
  clienteId: "",
  activo: true,
  contrasena: "",
};

const pageSize = 10;

function formatDate(value?: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function getClientName(client: Client) {
  return client.razonSocial ?? client.empresa ?? client.nombre;
}

function toFormState(user: User): UserFormState {
  return {
    nombres: user.nombres ?? user.nombre.split(" ")[0] ?? "",
    apellidos: user.apellidos ?? user.nombre.split(" ").slice(1).join(" "),
    correo: user.correo,
    telefono: user.telefono ?? "",
    rol: user.backendRol ?? "TECNICO",
    clienteId: user.clientId ?? "",
    activo: user.activo ?? user.estado !== "Inactivo",
    contrasena: "",
  };
}

function getUserClientLabel(user: User, clientsById: Map<string, Client>) {
  if (!user.clientId) return "-";
  const client = clientsById.get(user.clientId);
  return client ? getClientName(client) : `Cliente ID ${user.clientId}`;
}

export default function AdminUsers() {
  const { user: authUser } = useAuth();
  const { notify } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [referenceUsers, setReferenceUsers] = useState<User[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"todos" | BackendUserRole>("todos");
  const [statusFilter, setStatusFilter] = useState<"todos" | "activos" | "inactivos">("todos");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetSaving, setResetSaving] = useState(false);
  const [resetResult, setResetResult] = useState<{ user: User; result: PasswordResetResult } | null>(null);

  const clientsById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);

  const roleIdsByRole = useMemo(() => {
    const map = new Map<BackendUserRole, number>();
    [...referenceUsers, ...users].forEach((user) => {
      if (user.backendRol && typeof user.rolId === "number") {
        map.set(user.backendRol, user.rolId);
      }
    });
    return map;
  }, [referenceUsers, users]);

  const clientOptions = useMemo(() => {
    return clients.filter((client) => client.activo !== false || client.id === form.clienteId);
  }, [clients, form.clienteId]);

  const loadUsers = () => {
    setLoading(true);
    setErrorMessage(null);
    const filters: UserListFilters = {};
    if (roleFilter !== "todos") filters.rol = roleFilter;
    if (statusFilter !== "todos") filters.activo = statusFilter === "activos";

    const filteredUsersPromise = getUsers(filters);
    const referenceUsersPromise = Object.keys(filters).length > 0 ? getUsers() : filteredUsersPromise;

    Promise.all([filteredUsersPromise, referenceUsersPromise, getClients()])
      .then(([loadedUsers, loadedReferenceUsers, loadedClients]) => {
        setUsers(loadedUsers);
        setReferenceUsers(loadedReferenceUsers);
        setClients(loadedClients);
      })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar usuarios.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUsers();
  }, [roleFilter, statusFilter]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return users;
    return users.filter((user) =>
      [
        user.nombre,
        user.nombres,
        user.apellidos,
        user.correo,
        user.telefono,
        user.backendRol ? roleLabels[user.backendRol] : user.rol,
        getUserClientLabel(user, clientsById),
        user.estado,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [users, query, clientsById]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedUsers = useMemo(() => {
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const matchesCurrentFilters = (user: User) => {
    const matchesRole = roleFilter === "todos" || user.backendRol === roleFilter;
    const active = user.activo ?? user.estado !== "Inactivo";
    const matchesStatus = statusFilter === "todos" || active === (statusFilter === "activos");
    return matchesRole && matchesStatus;
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (user: User) => {
    setEditingUser(user);
    setForm(toFormState(user));
    setFormErrors({});
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingUser(null);
    setForm(emptyForm);
    setFormErrors({});
  };

  const getRoleId = (role: BackendUserRole) => roleIdsByRole.get(role);

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.nombres.trim()) nextErrors.nombres = "Ingresa nombres";
    if (!form.apellidos.trim()) nextErrors.apellidos = "Ingresa apellidos";
    if (!form.correo.trim()) nextErrors.correo = "Ingresa correo";
    if (!/^\S+@\S+\.\S+$/.test(form.correo.trim())) nextErrors.correo = "Ingresa un correo valido";
    if (!editingUser && form.contrasena.length < 6) nextErrors.contrasena = "Minimo 6 caracteres";
    if (!roleOptions.some((option) => option.value === form.rol)) nextErrors.rol = "Selecciona un rol valido";
    if (!getRoleId(form.rol)) nextErrors.rol = "No se pudo identificar este rol desde el backend";
    if (form.rol === "CLIENTE" && !form.clienteId) nextErrors.clienteId = "Selecciona una empresa cliente";
    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildCreatePayload = (): UserCreatePayload => ({
    cliente_id: form.rol === "CLIENTE" ? Number(form.clienteId) : null,
    rol_id: getRoleId(form.rol) ?? 0,
    nombres: form.nombres.trim(),
    apellidos: form.apellidos.trim(),
    correo: form.correo.trim().toLowerCase(),
    telefono: form.telefono.trim() || null,
    activo: form.activo,
    contrasena: form.contrasena,
  });

  const buildUpdatePayload = (): UserUpdatePayload => ({
    cliente_id: form.rol === "CLIENTE" ? Number(form.clienteId) : null,
    rol_id: getRoleId(form.rol) ?? 0,
    nombres: form.nombres.trim(),
    apellidos: form.apellidos.trim(),
    correo: form.correo.trim().toLowerCase(),
    telefono: form.telefono.trim() || null,
    activo: form.activo,
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateForm()) return;

    try {
      setSaving(true);
      if (editingUser) {
        const updated = await updateUser(editingUser.id, buildUpdatePayload());
        setUsers((current) => current.map((user) => (user.id === updated.id ? updated : user)).filter(matchesCurrentFilters));
        setReferenceUsers((current) => current.map((user) => (user.id === updated.id ? updated : user)));
        notify({ type: "success", title: "Usuario actualizado", message: `${updated.nombre} fue guardado correctamente.` });
      } else {
        const created = await createUser(buildCreatePayload());
        setUsers((current) => (matchesCurrentFilters(created) ? [created, ...current] : current));
        setPage(1);
        setReferenceUsers((current) => [created, ...current]);
        notify({ type: "success", title: "Usuario creado", message: `${created.nombre} ya aparece en el listado.` });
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
    const nextStatus = !(statusTarget.activo ?? statusTarget.estado !== "Inactivo");
    try {
      setStatusSaving(true);
      const updated = await updateUser(statusTarget.id, { activo: nextStatus });
      setUsers((current) => current.map((user) => (user.id === updated.id ? updated : user)).filter(matchesCurrentFilters));
      setReferenceUsers((current) => current.map((user) => (user.id === updated.id ? updated : user)));
      notify({
        type: "success",
        title: nextStatus ? "Usuario activado" : "Usuario desactivado",
        message: `${updated.nombre} ahora figura como ${updated.estado}.`,
      });
      setStatusTarget(null);
    } catch (error) {
      notify({ type: "error", title: "No se pudo cambiar el estado", message: getApiErrorMessage(error) });
    } finally {
      setStatusSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!resetTarget) return;
    const target = resetTarget;
    try {
      setResetSaving(true);
      const result = await resetUserPassword(target.id);
      const markAsPending = (current: User[]) =>
        current.map((user) => (user.id === target.id ? { ...user, debeCambiarPassword: true } : user));
      setUsers(markAsPending);
      setReferenceUsers(markAsPending);
      setResetResult({ user: target, result });
      setResetTarget(null);
      notify({ type: "success", title: "Contrasena restablecida", message: "La contrasena temporal fue generada." });
    } catch (error) {
      notify({ type: "error", title: "No se pudo restablecer", message: getApiErrorMessage(error) });
    } finally {
      setResetSaving(false);
    }
  };

  const handleCopyTemporaryPassword = async () => {
    if (!resetResult) return;
    try {
      await navigator.clipboard.writeText(resetResult.result.password_temporal);
      notify({ type: "success", title: "Contrasena copiada" });
    } catch {
      notify({ type: "error", title: "No se pudo copiar", message: "Copia la contrasena manualmente desde el campo." });
    }
  };

  const handleRoleChange = (role: BackendUserRole) => {
    setForm((current) => ({
      ...current,
      rol: role,
      clienteId: role === "CLIENTE" ? current.clienteId : "",
    }));
  };

  return (
    <div>
      <PageHeader
        title="Usuarios y roles"
        description="Gestiona cuentas de clientes, tecnicos y administradores con sus accesos vigentes."
        action={
          <Button icon={<Plus className="h-4 w-4" />} type="button" onClick={openCreateModal}>
            Nuevo usuario
          </Button>
        }
      />

      <Card>
        <CardHeader title="Usuarios registrados" />
        <CardBody>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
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
                  placeholder="Nombre, correo o empresa"
                />
              </div>
            </FormField>
            <FormField label="Rol">
              <SearchableSelect
                value={roleFilter}
                options={[
                  { value: "todos", label: "Todos" },
                  { value: "TECNICO", label: "Tecnicos" },
                  { value: "ADMINISTRADOR", label: "Administradores" },
                  { value: "CLIENTE", label: "Clientes" },
                ]}
                placeholder="Todos"
                searchPlaceholder="Buscar rol..."
                onChange={(value) => {
                  setRoleFilter(value as typeof roleFilter);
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
            <ErrorState message={errorMessage} onRetry={loadUsers} />
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5 pt-0">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="Sin usuarios encontrados" description="Ajusta la busqueda o crea un usuario nuevo." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] divide-y divide-slate-100 text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Nombre</th>
                    <th className="px-5 py-3 font-semibold">Correo</th>
                    <th className="px-5 py-3 font-semibold">Rol</th>
                    <th className="px-5 py-3 font-semibold">Empresa</th>
                    <th className="px-5 py-3 font-semibold">Telefono</th>
                    <th className="px-5 py-3 font-semibold">Estado</th>
                    <th className="px-5 py-3 font-semibold">Creacion</th>
                    <th className="px-5 py-3 text-right font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedUsers.map((user) => {
                    const active = user.activo ?? user.estado !== "Inactivo";
                    const menuItems: ActionMenuItem[] = [
                      {
                        label: "Editar",
                        icon: <Edit3 className="h-4 w-4" />,
                        onSelect: () => openEditModal(user),
                      },
                      {
                        label: active ? "Desactivar" : "Activar",
                        icon: active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />,
                        tone: active ? "danger" : "default",
                        onSelect: () => setStatusTarget(user),
                      },
                    ];

                    if (authUser?.id !== user.id) {
                      menuItems.splice(1, 0, {
                        label: "Restablecer contrasena",
                        icon: <KeyRound className="h-4 w-4" />,
                        onSelect: () => setResetTarget(user),
                      });
                    }

                    return (
                      <tr key={user.id} className="hover:bg-slate-50">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                              <UserCog className="h-4 w-4" />
                            </div>
                            <span className="font-semibold text-slate-950">{user.nombre}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-600">{user.correo}</td>
                        <td className="px-5 py-4">
                          <Badge tone={user.backendRol === "ADMINISTRADOR" ? "violet" : user.backendRol === "TECNICO" ? "blue" : "cyan"}>
                            {user.backendRol ? roleLabels[user.backendRol] : user.rol}
                          </Badge>
                        </td>
                        <td className="px-5 py-4 text-slate-600">{getUserClientLabel(user, clientsById)}</td>
                        <td className="px-5 py-4 text-slate-600">{user.telefono || "-"}</td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Badge tone={active ? "green" : "slate"}>{active ? "Activo" : "Inactivo"}</Badge>
                            {user.debeCambiarPassword ? <Badge tone="amber">Cambio requerido</Badge> : null}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-600">{formatDate(user.fechaCreacion)}</td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end">
                            <ActionMenu label={`Acciones de ${user.nombre}`} items={menuItems} />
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
        title={editingUser ? "Editar usuario" : "Nuevo usuario"}
        onClose={closeFormModal}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeFormModal}>
              Cancelar
            </Button>
            <Button type="submit" form="user-form" loading={saving}>
              Guardar
            </Button>
          </div>
        }
      >
        <form id="user-form" className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombres" error={formErrors.nombres}>
              <input className={inputClassName} value={form.nombres} onChange={(event) => setForm((current) => ({ ...current, nombres: event.target.value }))} />
            </FormField>
            <FormField label="Apellidos" error={formErrors.apellidos}>
              <input className={inputClassName} value={form.apellidos} onChange={(event) => setForm((current) => ({ ...current, apellidos: event.target.value }))} />
            </FormField>
          </div>
          <FormField label="Correo" error={formErrors.correo}>
            <input className={inputClassName} type="email" value={form.correo} onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Telefono">
              <input className={inputClassName} value={form.telefono} onChange={(event) => setForm((current) => ({ ...current, telefono: event.target.value }))} />
            </FormField>
            <FormField label="Rol" error={formErrors.rol}>
              <SearchableSelect
                value={form.rol}
                options={roleOptions}
                placeholder="Selecciona un rol"
                searchPlaceholder="Buscar rol..."
                onChange={(value) => handleRoleChange(value as BackendUserRole)}
              />
            </FormField>
          </div>
          {form.rol === "CLIENTE" ? (
            <FormField label="Empresa cliente" error={formErrors.clienteId}>
              <SearchableSelect
                value={form.clienteId}
                options={clientOptions.map((client) => ({
                  value: client.id,
                  label: getClientName(client),
                  description: client.activo === false ? "Inactiva" : undefined,
                }))}
                placeholder="Selecciona una empresa"
                searchPlaceholder="Buscar empresa..."
                emptyMessage="Sin empresas encontradas"
                onChange={(value) => setForm((current) => ({ ...current, clienteId: value }))}
              />
            </FormField>
          ) : null}
          {!editingUser ? (
            <FormField label="Contrasena" error={formErrors.contrasena}>
              <input
                className={inputClassName}
                type="password"
                value={form.contrasena}
                onChange={(event) => setForm((current) => ({ ...current, contrasena: event.target.value }))}
              />
            </FormField>
          ) : null}
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              checked={form.activo}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              type="checkbox"
              onChange={(event) => setForm((current) => ({ ...current, activo: event.target.checked }))}
            />
            Usuario activo
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget && (statusTarget.activo ?? statusTarget.estado !== "Inactivo") ? "Desactivar usuario" : "Activar usuario"}
        message={
          statusTarget && (statusTarget.activo ?? statusTarget.estado !== "Inactivo")
            ? `El usuario ${statusTarget.nombre} no podra iniciar sesion mientras este inactivo.`
            : `El usuario ${statusTarget?.nombre ?? "seleccionado"} volvera a tener acceso segun su rol.`
        }
        confirmText={statusTarget && (statusTarget.activo ?? statusTarget.estado !== "Inactivo") ? "Desactivar" : "Activar"}
        loading={statusSaving}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatusChange}
      />

      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Restablecer contrasena"
        message={`Se generara una contrasena temporal para ${resetTarget?.nombre ?? "el usuario"}. En el proximo ingreso debera crear una contrasena nueva.`}
        confirmText="Restablecer contrasena"
        loading={resetSaving}
        onCancel={() => {
          if (!resetSaving) setResetTarget(null);
        }}
        onConfirm={handlePasswordReset}
      />

      {resetResult ? (
        <Modal
          open={Boolean(resetResult)}
          title="Contrasena temporal generada"
          description="Se muestra una sola vez en esta pantalla."
          onClose={() => setResetResult(null)}
          footer={
            <div className="flex justify-end">
              <Button type="button" onClick={() => setResetResult(null)}>
                Entendido
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-950">{resetResult.user.nombre}</p>
              <p className="text-sm text-slate-500">{resetResult.user.correo}</p>
            </div>
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Entrega esta contrasena por un canal seguro. No se guarda en el navegador.
            </div>
            <FormField label="Contrasena temporal">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input className={`${inputClassName} font-mono`} readOnly value={resetResult.result.password_temporal} />
                <Button icon={<Copy className="h-4 w-4" />} type="button" variant="secondary" onClick={handleCopyTemporaryPassword}>
                  Copiar
                </Button>
              </div>
            </FormField>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
