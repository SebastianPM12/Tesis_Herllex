import { Settings } from "lucide-react";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { PageHeader } from "../../components/common/PageHeader";

export default function AdminSettings() {
  return (
    <div>
      <PageHeader title="Configuracion" description="Opciones visuales preparadas para una futura integracion administrativa." />
      <Card>
        <CardHeader title="Preferencias de mesa de ayuda" />
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2">
            {["Notificaciones internas", "Asignacion manual", "Estados del ticket", "Metricas de clasificacion"].map((item) => (
              <div key={item} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <Settings className="h-5 w-5 text-blue-700" />
                <span className="text-sm font-semibold text-slate-800">{item}</span>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

