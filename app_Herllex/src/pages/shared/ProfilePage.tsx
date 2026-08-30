import { ShieldCheck, UserCircle } from "lucide-react";
import { Badge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { PageHeader } from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";

const permissions = {
  cliente: [
    "Registrar incidencias",
    "Consultar sus tickets",
    "Responder al tecnico",
    "Consultar notificaciones",
  ],
  tecnico: [
    "Ver tickets asignados",
    "Corregir clasificacion final",
    "Registrar respuestas y solucion",
    "Marcar tickets como resueltos",
  ],
  admin: [
    "Ver todos los tickets",
    "Asignar y reasignar tecnicos",
    "Administrar clientes, sistemas y usuarios",
    "Consultar reportes y notificaciones",
  ],
};

export default function ProfilePage() {
  const { user } = useAuth();
  const role = user?.rol ?? "cliente";

  return (
    <div>
      <PageHeader title="Mi perfil" description="Informacion visual del usuario autenticado en la plataforma." />

      <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <Card>
          <CardBody>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <UserCircle className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-slate-950">{user?.nombre}</h2>
                <p className="text-sm text-slate-500">{user?.correo}</p>
              </div>
            </div>
            <div className="mt-6 grid gap-3">
              <Info label="Rol" value={role === "admin" ? "Administrador" : role === "tecnico" ? "Tecnico" : "Cliente"} />
              {user?.area ? <Info label="Area" value={user.area} /> : null}
              {user?.empresa ? <Info label="Empresa" value={user.empresa} /> : null}
              <Info label="Estado" value={user?.estado ?? "Activo"} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Permisos del rol" description="Alcance visual segun el tipo de usuario." />
          <CardBody>
            <div className="grid gap-3 sm:grid-cols-2">
              {permissions[role].map((permission) => (
                <div key={permission} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  <span className="text-sm font-medium text-slate-700">{permission}</span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <span className="text-sm text-slate-500">{label}</span>
      <Badge tone="blue">{value}</Badge>
    </div>
  );
}

