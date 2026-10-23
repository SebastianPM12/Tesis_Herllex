import type { TechnicianLoadItem } from "../../types/dashboard";
import { Card, CardBody, CardHeader } from "../common/Card";

export function TechnicianWorkloadTable({ items }: { items: TechnicianLoadItem[] }) {
  return (
    <Card>
      <CardHeader title="Carga tecnica activa" description="Tickets abiertos distribuidos por responsable y estado." />
      <CardBody className="p-0">
        <div className="overflow-x-auto">
          <table className="min-w-[680px] w-full text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr><th className="px-5 py-3">Responsable</th><th className="px-4 py-3">Asignados</th><th className="px-4 py-3">En proceso</th><th className="px-4 py-3">Alta/Crítica</th><th className="px-4 py-3 text-right">Total activo</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-500">No hay carga activa.</td></tr> : items.map((item) => (
                <tr key={item.tecnicoId ?? "unassigned"}>
                  <td className="px-5 py-3 font-semibold text-slate-900">{item.tecnico}</td><td className="px-4 py-3 text-slate-600">{item.asignados}</td><td className="px-4 py-3 text-slate-600">{item.enProceso}</td><td className="px-4 py-3 text-slate-600">{item.altaOCritica}</td><td className="px-4 py-3 text-right font-semibold text-slate-900">{item.totalActivos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardBody>
    </Card>
  );
}
