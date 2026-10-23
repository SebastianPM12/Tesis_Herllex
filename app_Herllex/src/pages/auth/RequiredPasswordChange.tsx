import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { Card, CardBody } from "../../components/common/Card";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { useAuth } from "../../context/AuthContext";
import { completeRequiredPasswordChange, getApiErrorMessage } from "../../services/api";
import type { RequiredPasswordChangePayload, UserRole } from "../../types/user";

const dashboardByRole: Record<UserRole, string> = {
  cliente: "/cliente/dashboard",
  tecnico: "/tecnico/dashboard",
  supervisor: "/supervisor/dashboard",
  admin: "/admin/dashboard",
};

const passwordMinLength = 6;
const passwordMaxLength = 128;

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "HS";
}

export default function RequiredPasswordChange() {
  const { user, isLoading, updateAuthenticatedUser } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<RequiredPasswordChangePayload>({
    contrasena_nueva: "",
    contrasena_nueva_confirmacion: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const initials = useMemo(() => getInitials(user?.nombre ?? "Herlles Support"), [user?.nombre]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-sm font-medium text-slate-500">
        Validando sesion...
      </main>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!user.debeCambiarPassword) return <Navigate to={dashboardByRole[user.rol]} replace />;

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    const newPassword = form.contrasena_nueva.trim();
    const confirmation = form.contrasena_nueva_confirmacion.trim();

    if (!newPassword) {
      nextErrors.contrasena_nueva = "Ingresa una nueva contrasena";
    } else if (newPassword.length < passwordMinLength) {
      nextErrors.contrasena_nueva = `Minimo ${passwordMinLength} caracteres`;
    } else if (newPassword.length > passwordMaxLength) {
      nextErrors.contrasena_nueva = `Maximo ${passwordMaxLength} caracteres`;
    }

    if (!confirmation) {
      nextErrors.contrasena_nueva_confirmacion = "Confirma la nueva contrasena";
    } else if (newPassword && confirmation !== newPassword) {
      nextErrors.contrasena_nueva_confirmacion = "Las contrasenas no coinciden";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateForm()) return;

    try {
      setSaving(true);
      const updatedUser = await completeRequiredPasswordChange({
        contrasena_nueva: form.contrasena_nueva.trim(),
        contrasena_nueva_confirmacion: form.contrasena_nueva_confirmacion.trim(),
      });
      updateAuthenticatedUser(updatedUser);
      setForm({ contrasena_nueva: "", contrasena_nueva_confirmacion: "" });
      notify({ type: "success", title: "Contrasena actualizada", message: "Ya puedes continuar usando la plataforma." });
      navigate(dashboardByRole[updatedUser.rol], { replace: true });
    } catch (error) {
      notify({ type: "error", title: "No se pudo actualizar", message: getApiErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <Card className="w-full max-w-3xl overflow-hidden">
        <div className="grid md:grid-cols-[0.85fr_1.15fr]">
          <section className="bg-slate-950 p-6 text-white sm:p-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-blue-600">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-8 text-2xl font-semibold">Actualiza tu contrasena</h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Tu cuenta fue restablecida por administracion. Define una contrasena propia para continuar.
            </p>
            <div className="mt-8 rounded-md border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-md bg-white text-sm font-bold text-slate-950">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{user.nombre}</p>
                  <p className="truncate text-xs text-slate-300">{user.correo}</p>
                </div>
              </div>
            </div>
          </section>

          <CardBody className="p-6 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Nueva contrasena</h2>
                <p className="text-sm text-slate-500">Usala en tu proximo inicio de sesion.</p>
              </div>
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              <FormField label="Nueva contrasena" error={errors.contrasena_nueva}>
                <div className="relative">
                  <input
                    className={`${inputClassName} pr-11`}
                    type={showNewPassword ? "text" : "password"}
                    value={form.contrasena_nueva}
                    autoComplete="new-password"
                    onChange={(event) => setForm((current) => ({ ...current, contrasena_nueva: event.target.value }))}
                  />
                  <button
                    aria-label={showNewPassword ? "Ocultar contrasena nueva" : "Mostrar contrasena nueva"}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100"
                    type="button"
                    onClick={() => setShowNewPassword((current) => !current)}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <FormField label="Confirmar nueva contrasena" error={errors.contrasena_nueva_confirmacion}>
                <div className="relative">
                  <input
                    className={`${inputClassName} pr-11`}
                    type={showConfirmPassword ? "text" : "password"}
                    value={form.contrasena_nueva_confirmacion}
                    autoComplete="new-password"
                    onChange={(event) => setForm((current) => ({ ...current, contrasena_nueva_confirmacion: event.target.value }))}
                  />
                  <button
                    aria-label={showConfirmPassword ? "Ocultar confirmacion" : "Mostrar confirmacion"}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100"
                    type="button"
                    onClick={() => setShowConfirmPassword((current) => !current)}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <Button className="w-full" loading={saving} type="submit">
                Guardar y continuar
              </Button>
            </form>
          </CardBody>
        </div>
      </Card>
    </main>
  );
}
