import { Building2, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Phone, Save, ShieldCheck } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { PageHeader } from "../../components/common/PageHeader";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { useAuth } from "../../context/AuthContext";
import { changeCurrentUserPassword, getApiErrorMessage, updateCurrentUserProfile } from "../../services/api";
import type { User } from "../../types/user";
import { cn } from "../../utils/classNames";

interface ProfileFormState {
  nombres: string;
  apellidos: string;
  correo: string;
  telefono: string;
}

interface PasswordFormState {
  contrasenaActual: string;
  contrasenaNueva: string;
  contrasenaConfirmacion: string;
}

type PasswordVisibility = Record<keyof PasswordFormState, boolean>;

const emptyForm: ProfileFormState = {
  nombres: "",
  apellidos: "",
  correo: "",
  telefono: "",
};

const emptyPasswordForm: PasswordFormState = {
  contrasenaActual: "",
  contrasenaNueva: "",
  contrasenaConfirmacion: "",
};

const roleLabel = {
  admin: "Administrador",
  tecnico: "Técnico",
  supervisor: "Supervisor Técnico",
  cliente: "Cliente",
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

function normalizeForm(form: ProfileFormState) {
  return {
    nombres: form.nombres.trim(),
    apellidos: form.apellidos.trim(),
    correo: form.correo.trim().toLowerCase(),
    telefono: form.telefono.trim(),
  };
}

function passwordPolicyMessage(value: string) {
  if (value.length < 6) return "La nueva contrasena debe tener al menos 6 caracteres.";
  if (value.length > 128) return "La nueva contrasena debe tener maximo 128 caracteres.";
  return null;
}

function ReadOnlyItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white text-slate-500 shadow-sm ring-1 ring-slate-100">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function PasswordInput({
  label,
  value,
  visible,
  error,
  autoComplete,
  onChange,
  onToggle,
}: {
  label: string;
  value: string;
  visible: boolean;
  error?: string;
  autoComplete: string;
  onChange: (value: string) => void;
  onToggle: () => void;
}) {
  return (
    <FormField label={label} error={error}>
      <div className="relative">
        <input
          className={cn(inputClassName, "pr-10")}
          type={visible ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          aria-label={visible ? "Ocultar contrasena" : "Mostrar contrasena"}
          className="focus-ring absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          type="button"
          onClick={onToggle}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </FormField>
  );
}

export default function ProfilePage() {
  const { user, updateAuthenticatedUser } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState<ProfileFormState>(emptyForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [passwordForm, setPasswordForm] = useState<PasswordFormState>(emptyPasswordForm);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [passwordVisible, setPasswordVisible] = useState<PasswordVisibility>({
    contrasenaActual: false,
    contrasenaNueva: false,
    contrasenaConfirmacion: false,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setForm(toProfileForm(user));
    setFormErrors({});
  }, [user]);

  const initialForm = useMemo(() => toProfileForm(user), [user]);
  const hasChanges = useMemo(() => JSON.stringify(normalizeForm(form)) !== JSON.stringify(normalizeForm(initialForm)), [form, initialForm]);
  const initials = getInitials(user?.nombre);
  const currentRoleLabel = user ? roleLabel[user.rol] : "Usuario";
  const accountValue = user?.empresa ?? (user?.clientId ? `Cliente ID ${user.clientId}` : "Usuario interno");

  const validateProfileForm = () => {
    const normalized = normalizeForm(form);
    const nextErrors: Record<string, string> = {};

    if (normalized.nombres.length < 2) nextErrors.nombres = "Ingresa al menos 2 caracteres.";
    if (normalized.nombres.length > 100) nextErrors.nombres = "Maximo 100 caracteres.";
    if (normalized.apellidos.length < 2) nextErrors.apellidos = "Ingresa al menos 2 caracteres.";
    if (normalized.apellidos.length > 100) nextErrors.apellidos = "Maximo 100 caracteres.";
    if (!/^\S+@\S+\.\S+$/.test(normalized.correo)) nextErrors.correo = "Ingresa un correo electronico valido.";
    if (normalized.correo.length > 150) nextErrors.correo = "Maximo 150 caracteres.";
    if (normalized.telefono.length > 30) nextErrors.telefono = "Maximo 30 caracteres.";

    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validatePasswordForm = () => {
    const nextErrors: Record<string, string> = {};

    if (!passwordForm.contrasenaActual) nextErrors.contrasenaActual = "Ingresa tu contrasena actual.";

    const policyError = passwordPolicyMessage(passwordForm.contrasenaNueva);
    if (policyError) nextErrors.contrasenaNueva = policyError;

    if (!passwordForm.contrasenaConfirmacion) {
      nextErrors.contrasenaConfirmacion = "Confirma la nueva contrasena.";
    } else if (passwordForm.contrasenaNueva !== passwordForm.contrasenaConfirmacion) {
      nextErrors.contrasenaConfirmacion = "Las contrasenas no coinciden.";
    }

    if (passwordForm.contrasenaActual && passwordForm.contrasenaActual === passwordForm.contrasenaNueva) {
      nextErrors.contrasenaNueva = "La nueva contrasena debe ser diferente de la actual.";
    }

    setPasswordErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !validateProfileForm()) return;

    const normalized = normalizeForm(form);

    try {
      setSavingProfile(true);
      const updated = await updateCurrentUserProfile({
        nombres: normalized.nombres,
        apellidos: normalized.apellidos,
        correo: normalized.correo,
        telefono: normalized.telefono || null,
      });
      updateAuthenticatedUser(updated);
      setForm(toProfileForm(updated));
      notify({ type: "success", title: "Perfil actualizado", message: "Tu informacion personal fue guardada correctamente." });
    } catch (error) {
      notify({ type: "error", title: "No se pudo guardar", message: getApiErrorMessage(error) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validatePasswordForm()) return;

    try {
      setSavingPassword(true);
      await changeCurrentUserPassword({
        contrasena_actual: passwordForm.contrasenaActual,
        contrasena_nueva: passwordForm.contrasenaNueva,
        contrasena_nueva_confirmacion: passwordForm.contrasenaConfirmacion,
      });
      setPasswordForm(emptyPasswordForm);
      setPasswordErrors({});
      setPasswordVisible({ contrasenaActual: false, contrasenaNueva: false, contrasenaConfirmacion: false });
      notify({ type: "success", title: "Contrasena actualizada", message: "Tu nueva contrasena ya esta activa." });
    } catch (error) {
      notify({ type: "error", title: "No se pudo cambiar la contrasena", message: getApiErrorMessage(error) });
    } finally {
      setSavingPassword(false);
    }
  };

  const togglePasswordVisibility = (field: keyof PasswordFormState) => {
    setPasswordVisible((current) => ({ ...current, [field]: !current[field] }));
  };

  return (
    <div>
      <PageHeader title="Mi perfil" description="Administra tu informacion personal, consulta tu acceso y protege tu cuenta." />

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <CardBody className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-slate-900 text-2xl font-bold text-white shadow-lg shadow-slate-200">
                  {initials}
                </div>
                <h2 className="mt-4 max-w-full break-words text-xl font-semibold text-slate-950">{user?.nombre ?? "Usuario"}</h2>
                <p className="mt-1 max-w-full break-all text-sm text-slate-500">{user?.correo ?? "Sin correo"}</p>
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {currentRoleLabel}
                </span>
              </div>

              <div className="grid gap-3">
                <ReadOnlyItem icon={<Building2 className="h-4 w-4" />} label="Empresa / cuenta" value={accountValue} />
                <ReadOnlyItem icon={<LockKeyhole className="h-4 w-4" />} label="Rol" value={currentRoleLabel} />
              </div>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Informacion personal" description="Estos campos actualizan unicamente tu propio perfil." />
            <CardBody>
              <form className="space-y-6" onSubmit={handleProfileSubmit}>
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField label="Nombres *" error={formErrors.nombres}>
                    <input
                      className={inputClassName}
                      value={form.nombres}
                      autoComplete="given-name"
                      onChange={(event) => setForm((current) => ({ ...current, nombres: event.target.value }))}
                    />
                  </FormField>
                  <FormField label="Apellidos *" error={formErrors.apellidos}>
                    <input
                      className={inputClassName}
                      value={form.apellidos}
                      autoComplete="family-name"
                      onChange={(event) => setForm((current) => ({ ...current, apellidos: event.target.value }))}
                    />
                  </FormField>
                  <FormField label="Correo electronico *" error={formErrors.correo}>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        className={cn(inputClassName, "pl-9")}
                        type="email"
                        value={form.correo}
                        autoComplete="email"
                        onChange={(event) => setForm((current) => ({ ...current, correo: event.target.value }))}
                      />
                    </div>
                  </FormField>
                  <FormField label="Telefono" error={formErrors.telefono} hint="Opcional.">
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        className={cn(inputClassName, "pl-9")}
                        value={form.telefono}
                        autoComplete="tel"
                        onChange={(event) => setForm((current) => ({ ...current, telefono: event.target.value }))}
                      />
                    </div>
                  </FormField>
                </div>

                <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-500">Rol y empresa se gestionan desde Administracion de usuarios.</p>
                  <Button icon={<Save className="h-4 w-4" />} type="submit" loading={savingProfile} disabled={!hasChanges || savingProfile}>
                    {savingProfile ? "Guardando..." : "Guardar cambios"}
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Seguridad" description="Cambia tu contrasena sin modificar tu rol ni permisos." />
            <CardBody>
              <form className="space-y-6" onSubmit={handlePasswordSubmit}>
                <div className="grid gap-4 lg:grid-cols-3">
                  <PasswordInput
                    label="Contrasena actual *"
                    value={passwordForm.contrasenaActual}
                    visible={passwordVisible.contrasenaActual}
                    error={passwordErrors.contrasenaActual}
                    autoComplete="current-password"
                    onChange={(value) => setPasswordForm((current) => ({ ...current, contrasenaActual: value }))}
                    onToggle={() => togglePasswordVisibility("contrasenaActual")}
                  />
                  <PasswordInput
                    label="Nueva contrasena *"
                    value={passwordForm.contrasenaNueva}
                    visible={passwordVisible.contrasenaNueva}
                    error={passwordErrors.contrasenaNueva}
                    autoComplete="new-password"
                    onChange={(value) => setPasswordForm((current) => ({ ...current, contrasenaNueva: value }))}
                    onToggle={() => togglePasswordVisibility("contrasenaNueva")}
                  />
                  <PasswordInput
                    label="Confirmar nueva *"
                    value={passwordForm.contrasenaConfirmacion}
                    visible={passwordVisible.contrasenaConfirmacion}
                    error={passwordErrors.contrasenaConfirmacion}
                    autoComplete="new-password"
                    onChange={(value) => setPasswordForm((current) => ({ ...current, contrasenaConfirmacion: value }))}
                    onToggle={() => togglePasswordVisibility("contrasenaConfirmacion")}
                  />
                </div>

                <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-500">Politica actual: minimo 6 caracteres y una clave distinta a la actual.</p>
                  <Button icon={<KeyRound className="h-4 w-4" />} type="submit" loading={savingPassword} disabled={savingPassword}>
                    {savingPassword ? "Cambiando..." : "Cambiar contrasena"}
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
