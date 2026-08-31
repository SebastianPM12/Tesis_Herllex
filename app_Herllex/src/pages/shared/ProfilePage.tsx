import { Mail, Phone, Save } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { PageHeader } from "../../components/common/PageHeader";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage, updateUser } from "../../services/api";
import type { User } from "../../types/user";
import { cn } from "../../utils/classNames";

interface ProfileFormState {
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string;
}

const emptyForm: ProfileFormState = {
  nombres: "",
  apellidos: "",
  correo: "",
  telefono: "",
};

function getInitials(value?: string) {
  const parts = (value ?? "Usuario").split(" ").filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "U";
}

function toProfileForm(user: User | null): ProfileFormState {
  return {
    nombres: user?.nombres ?? user?.nombre?.split(" ")[0] ?? "",
    apellidos: user?.apellidos ?? user?.nombre?.split(" ").slice(1).join(" ") ?? "",
    correo: user?.correo ?? "",
    telefono: user?.telefono ?? "",
  };
}

export default function ProfilePage() {
  const { user, updateAuthenticatedUser } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState<ProfileFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(toProfileForm(user));
    setFormErrors({});
  }, [user]);

  const initialForm = useMemo(() => toProfileForm(user), [user]);
  const hasChanges = useMemo(() => JSON.stringify(form) !== JSON.stringify(initialForm), [form, initialForm]);
  const canEdit = user?.rol === "admin";

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    if (form.nombres.trim().length < 2) nextErrors.nombres = "Minimo 2 caracteres";
    if (form.apellidos.trim().length < 2) nextErrors.apellidos = "Minimo 2 caracteres";
    if (!/^\S+@\S+\.\S+$/.test(form.correo.trim())) nextErrors.correo = "Ingresa un correo valido";
    if (form.telefono.trim().length > 40) nextErrors.telefono = "Maximo 40 caracteres";
    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !canEdit || !validateForm()) return;

    try {
      setSaving(true);
      const updated = await updateUser(user.id, {
        nombres: form.nombres.trim(),
        apellidos: form.apellidos.trim(),
        correo: form.correo.trim().toLowerCase(),
        telefono: form.telefono.trim() || null,
      });
      updateAuthenticatedUser(updated);
      setForm(toProfileForm(updated));
      notify({ type: "success", title: "Perfil actualizado", message: "Tu informacion personal fue guardada correctamente." });
    } catch (error) {
      notify({ type: "error", title: "No se pudo guardar", message: getApiErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="Mi perfil" description="Actualiza tus datos personales de contacto." />

      <Card>
        <CardHeader title="Informacion personal" description="Datos visibles para identificar tu cuenta dentro de Herlles Support." />
        <CardBody>
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xl font-bold text-blue-700 ring-1 ring-blue-100">
                {getInitials(user?.nombre)}
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-slate-950">{user?.nombre ?? "Usuario"}</h2>
                <p className="truncate text-sm text-slate-500">{user?.correo ?? "Sin correo"}</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <FormField label="Nombres" error={formErrors.nombres}>
                <input
                  className={inputClassName}
                  value={form.nombres}
                  readOnly={!canEdit}
                  onChange={(event) => setForm((current) => ({ ...current, nombres: event.target.value }))}
                />
              </FormField>
              <FormField label="Apellidos" error={formErrors.apellidos}>
                <input
                  className={inputClassName}
                  value={form.apellidos}
                  readOnly={!canEdit}
                  onChange={(event) => setForm((current) => ({ ...current, apellidos: event.target.value }))}
                />
              </FormField>
              <FormField label="Correo electronico" error={formErrors.correo}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className={cn(inputClassName, "pl-9")}
                    type="email"
                    value={form.correo}
                    readOnly={!canEdit}
                    onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))}
                  />
                </div>
              </FormField>
              <FormField label="Telefono" error={formErrors.telefono}>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className={cn(inputClassName, "pl-9")}
                    value={form.telefono}
                    readOnly={!canEdit}
                    onChange={(event) => setForm((current) => ({ ...current, telefono: event.target.value }))}
                  />
                </div>
              </FormField>
            </div>

            {canEdit ? (
              <div className="flex justify-end border-t border-slate-100 pt-5">
                <Button icon={<Save className="h-4 w-4" />} type="submit" loading={saving} disabled={!hasChanges}>
                  Guardar cambios
                </Button>
              </div>
            ) : null}
          </form>
        </CardBody>
      </Card>
    </div>
  );
}