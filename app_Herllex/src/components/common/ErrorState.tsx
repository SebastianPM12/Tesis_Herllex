import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "./Button";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "No se pudo cargar la informacion",
  message = "La interfaz simulo un fallo de carga. Puedes intentar nuevamente.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-6 py-10 text-center text-rose-900">
      <AlertCircle className="h-8 w-8 text-rose-600" />
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 opacity-80">{message}</p>
      {onRetry ? (
        <Button className="mt-5" icon={<RotateCcw className="h-4 w-4" />} type="button" onClick={onRetry}>
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}

