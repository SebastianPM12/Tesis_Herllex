import { CheckCircle2, Circle } from "lucide-react";
import type { TicketStatus } from "../../types/ticket";
import { statusProgress } from "../../utils/formatters";

const steps = ["Ticket registrado", "Clasificado", "Asignado", "Primera respuesta", "En proceso", "Resuelto", "Cerrado"];

export function TicketTimeline({ status }: { status: TicketStatus }) {
  const currentStep = statusProgress[status];

  return (
    <div className="grid gap-3 sm:grid-cols-6">
      {steps.map((step, index) => {
        const active = index + 1 <= currentStep;
        return (
          <div key={step} className="flex items-center gap-3 sm:flex-col sm:items-start">
            <div className="flex items-center gap-2 sm:w-full">
              <span className={active ? "text-blue-600" : "text-slate-300"}>
                {active ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
              </span>
              {index < steps.length - 1 ? (
                <span className={active ? "hidden h-px flex-1 bg-blue-200 sm:block" : "hidden h-px flex-1 bg-slate-200 sm:block"} />
              ) : null}
            </div>
            <span className="text-sm font-medium text-slate-700">{step}</span>
          </div>
        );
      })}
    </div>
  );
}
