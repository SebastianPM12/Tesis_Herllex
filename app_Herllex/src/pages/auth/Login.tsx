import { Eye, EyeOff, LifeBuoy, LogIn } from "lucide-react";
import { FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { useToast } from "../../components/common/ToastProvider";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage } from "../../services/api";
import type { UserRole } from "../../types/user";

const dashboardByRole: Record<UserRole, string> = {
  cliente: "/cliente/dashboard",
  tecnico: "/tecnico/dashboard",
  supervisor: "/supervisor/dashboard",
  admin: "/admin/dashboard",
};

export default function Login() {
  const { login, user, isLoading, sessionEndReason } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [recordar, setRecordar] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-sm font-medium text-slate-500">
        Validando sesion...
      </main>
    );
  }

  if (user?.debeCambiarPassword) return <Navigate to="/cambiar-password" replace />;
  if (user) return <Navigate to={dashboardByRole[user.rol]} replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!correo.trim()) nextErrors.correo = "Ingresa tu correo electronico";
    if (!contrasena.trim()) nextErrors.contrasena = "Ingresa tu contrasena";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      setLoading(true);
      const authenticated = await login({ correo, contrasena, recordar });
      if (authenticated.debeCambiarPassword) {
        notify({ type: "warning", title: "Actualiza tu contrasena", message: "Debes crear una contrasena propia antes de continuar." });
        navigate("/cambiar-password", { replace: true });
        return;
      }

      notify({ type: "success", title: "Bienvenido", message: `Hola, ${authenticated.nombre}.` });
      navigate(dashboardByRole[authenticated.rol], { replace: true });
    } catch (error) {
      notify({
        type: "error",
        title: "No se pudo iniciar sesion",
        message: getApiErrorMessage(error, "Verifica el correo y la contrasena."),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-soft lg:grid-cols-[0.95fr_1.05fr]">
        <section className="hidden bg-slate-950 p-8 text-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-blue-600">
              <LifeBuoy className="h-6 w-6" />
            </div>
            <h1 className="mt-8 text-4xl font-semibold">Herlles Support</h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">
              Plataforma de gestion inteligente de incidencias para clientes y equipos tecnicos de Herlles S.A.C.
            </p>
          </div>
        </section>

        <section className="p-6 sm:p-10">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-600 text-white">
              <LifeBuoy className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-slate-950">Herlles Support</p>
              <p className="text-xs text-slate-500">Acceso a la plataforma</p>
            </div>
          </div>

          <div className="mx-auto max-w-md">
            <h2 className="text-2xl font-semibold text-slate-950">Iniciar sesion</h2>
            <p className="mt-2 text-sm text-slate-500">Ingresa tus credenciales para acceder al panel correspondiente.</p>

            {sessionEndReason && (
              <div role="alert" className="mt-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {sessionEndReason === "expired"
                  ? "Tu sesión expiró. Inicia sesión nuevamente para continuar."
                  : "Tu sesión terminó. Inicia sesión nuevamente para continuar."}
              </div>
            )}

            <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
              <FormField label="Correo electronico" error={errors.correo}>
                <input
                  className={inputClassName}
                  type="email"
                  value={correo}
                  onChange={(event) => setCorreo(event.target.value)}
                  placeholder="correo@empresa.com"
                />
              </FormField>
              <FormField label="Contrasena" error={errors.contrasena}>
                <div className="relative">
                  <input
                    className={`${inputClassName} pr-11`}
                    type={showPassword ? "text" : "password"}
                    value={contrasena}
                    onChange={(event) => setContrasena(event.target.value)}
                    placeholder="Ingresa tu contrasena"
                  />
                  <button
                    aria-label={showPassword ? "Ocultar contrasena" : "Mostrar contrasena"}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100"
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  checked={recordar}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  type="checkbox"
                  onChange={(event) => setRecordar(event.target.checked)}
                />
                Recordarme
              </label>

              <Button className="w-full" icon={<LogIn className="h-4 w-4" />} loading={loading} type="submit">
                Iniciar sesion
              </Button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
