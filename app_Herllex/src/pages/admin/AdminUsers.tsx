import { Search, UserCog } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "../../components/common/Badge";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { FormField, inputClassName } from "../../components/forms/FormField";
import { getTechnicians } from "../../services/api";
import type { User } from "../../types/user";

export default function AdminUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadUsers = () => {
    setLoading(true);
    setError(false);
    getTechnicians()
      .then(setUsers)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();
    return users.filter((user) => [user.nombre, user.correo, user.area].join(" ").toLowerCase().includes(normalized));
  }, [users, query]);

  return (
    <div>
      <PageHeader title="Usuarios / tecnicos" description="Equipo tecnico disponible por area y carga de tickets asignados." />
      <Card>
        <CardHeader title="Equipo de soporte" />
        <CardBody>
          <FormField label="Buscar" className="max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className={`${inputClassName} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, correo o area" />
            </div>
          </FormField>
        </CardBody>

        {error ? (
          <div className="p-5 pt-0">
            <ErrorState onRetry={loadUsers} />
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5 pt-0">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="Sin usuarios encontrados" description="Ajusta la busqueda para ver mas tecnicos." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Nombre</th>
                  <th className="px-5 py-3 font-semibold">Correo</th>
                  <th className="px-5 py-3 font-semibold">Rol</th>
                  <th className="px-5 py-3 font-semibold">Area</th>
                  <th className="px-5 py-3 font-semibold">Tickets asignados</th>
                  <th className="px-5 py-3 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((user) => (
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
                    <td className="px-5 py-4 capitalize text-slate-600">{user.rol}</td>
                    <td className="px-5 py-4">
                      <Badge tone="blue">{user.area}</Badge>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{user.ticketsAsignados}</td>
                    <td className="px-5 py-4">
                      <Badge tone={user.estado === "Activo" ? "green" : "slate"}>{user.estado}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

