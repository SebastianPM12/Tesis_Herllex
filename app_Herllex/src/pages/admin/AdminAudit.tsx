import { ClipboardList, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { Skeleton } from "../../components/common/Skeleton";
import { getApiErrorMessage } from "../../services/httpClient";
import { getAdminAudit, type AdminAuditEntry, type AdminAuditPage, type AuditResource } from "../../services/adminAudit";
import { formatDate } from "../../utils/formatters";

const PAGE_SIZE = 10;
const resourceNames: Record<AuditResource, string> = {
  USUARIO: "Usuario", CLIENTE: "Cliente", SISTEMA: "Sistema", CLIENTE_SISTEMA: "Asociación cliente y sistema",
};
const fieldNames: Record<string, string> = {
  nombres: "Nombres", apellidos: "Apellidos", correo: "Correo", telefono: "Teléfono",
  rol_id: "Rol (ID)", cliente_id: "Cliente (ID)", activo: "Activo", debe_cambiar_password: "Cambio de contraseña pendiente",
  razon_social: "Razón social", ruc: "RUC", direccion: "Dirección", nombre: "Nombre",
  descripcion: "Descripción", sistema_id: "Sistema (ID)",
};

function formatValue(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined || value === "") return "Sin registrar";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  return String(value);
}

function EntryChanges({ entry }: { entry: AdminAuditEntry }) {
  if (entry.accion === "RESTABLECER_PASSWORD" || entry.accion === "CAMBIAR_PASSWORD") {
    return <p className="text-xs text-slate-500">{entry.accion === "CAMBIAR_PASSWORD" ? "Se cambió la contraseña." : "Se restableció la contraseña."} La clave y su hash no se registran aquí.</p>;
  }
  const changed = Object.keys(entry.despues ?? {}).filter((key) => entry.antes === null || entry.antes[key] !== entry.despues?.[key]);
  if (!changed.length) return <p className="text-xs text-slate-500">Sin cambios en los campos registrados.</p>;
  return (
    <ul className="grid gap-2 text-xs sm:grid-cols-2">
      {changed.map((key) => (
        <li key={key} className="min-w-0 rounded-md bg-slate-50 px-3 py-2">
          <span className="font-semibold text-slate-700">{fieldNames[key] ?? key}:</span>{" "}
          <span className="break-words text-slate-600">
            {entry.antes ? `${formatValue(entry.antes[key])} → ` : ""}{formatValue(entry.despues?.[key])}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function AdminAudit() {
  const [page, setPage] = useState(1);
  const [resource, setResource] = useState<AuditResource | "">("");
  const [result, setResult] = useState<AdminAuditPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError(null);
    getAdminAudit(page, resource, PAGE_SIZE, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((cause) => { if (!controller.signal.aborted) setError(getApiErrorMessage(cause, "No se pudo cargar la auditoría.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
  }, [page, resource]);

  useEffect(() => {
    load();
    return () => { requestRef.current?.abort(); };
  }, [load]);

  return (
    <div className="min-w-0">
      <PageHeader title="Auditoría de cuentas y administración" description="Consulta quién cambió datos de cuentas, clientes, sistemas y asociaciones." />
      <Card>
        <CardHeader title="Registro de cambios" description="Los eventos se muestran del más reciente al más antiguo." action={
          <Button type="button" variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => { load(); }}>Actualizar</Button>
        } />
        <CardBody className="space-y-4">
          <label className="block max-w-sm text-sm font-medium text-slate-700">
            Tipo de registro
            <select className="focus-ring mt-2 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm" value={resource} onChange={(event) => { setResource(event.target.value as AuditResource | ""); setPage(1); }}>
              <option value="">Todos</option>
              {Object.entries(resourceNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {loading ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
            : error ? <ErrorState message={error} onRetry={() => { load(); }} />
            : !result?.items.length ? <EmptyState title="Sin cambios registrados" description="Todavía no hay acciones administrativas para este filtro." icon={ClipboardList} />
            : <ol className="space-y-3" aria-label="Cambios administrativos">
              {result.items.map((entry) => (
                <li key={entry.id} className="min-w-0 rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{entry.accion === "CREAR" ? "Creó" : entry.accion === "ACTUALIZAR" ? "Actualizó" : entry.accion === "CAMBIAR_PASSWORD" ? "Cambió la contraseña de" : "Restableció contraseña de"} {resourceNames[entry.recurso].toLowerCase()} #{entry.recurso_id}</p>
                    <time className="text-xs text-slate-500" dateTime={entry.fecha}>{formatDate(entry.fecha)}</time>
                  </div>
                  <p className="mb-3 mt-1 text-xs text-slate-500">Por {entry.actor_nombre}</p>
                  <EntryChanges entry={entry} />
                </li>
              ))}
            </ol>}
        </CardBody>
        {!loading && !error && result && result.total > 0 ? <Pagination page={page} totalPages={Math.ceil(result.total / PAGE_SIZE)} totalItems={result.total} pageSize={PAGE_SIZE} onPageChange={setPage} /> : null}
      </Card>
    </div>
  );
}
