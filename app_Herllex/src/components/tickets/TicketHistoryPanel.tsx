import { History, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage, getTicketHistory } from "../../services/api";
import { useTicketDataRefresh } from "../../hooks/useTicketDataRefresh";
import type { TicketHistoryItem } from "../../types/ticket";
import { formatDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Card, CardBody, CardHeader } from "../common/Card";
import { Skeleton } from "../common/Skeleton";

interface TicketHistoryPanelProps {
  ticketId: string;
  refreshKey?: string;
}

function formatChange(item: TicketHistoryItem) {
  if (item.tipoEventoCodigo === "SOLUCION_REGISTRADA" && item.valorNuevo) {
    return `Solucion propuesta: ${item.valorNuevo}`;
  }
  if (item.valorAnterior === null && item.valorNuevo === null) return null;
  return `${item.valorAnterior ?? "Sin valor"} -> ${item.valorNuevo ?? "Sin valor"}`;
}

export function TicketHistoryPanel({ ticketId, refreshKey }: TicketHistoryPanelProps) {
  const [items, setItems] = useState<TicketHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHistory = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    getTicketHistory(ticketId)
      .then((history) => setItems(history))
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudo cargar el historial.")))
      .finally(() => setLoading(false));
  }, [refreshKey, ticketId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);
  useTicketDataRefresh(loadHistory);

  return (
    <Card className="overflow-hidden">
      <CardHeader title="Historial" description="Eventos reales del ticket." />
      <CardBody>
        {errorMessage ? (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <p>{errorMessage}</p>
            <Button
              className="mt-3"
              icon={<RefreshCw className="h-4 w-4" />}
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadHistory}
            >
              Reintentar
            </Button>
          </div>
        ) : loading ? (
          <div className="max-h-[54vh] min-h-[220px] space-y-3 overflow-y-auto pr-2 xl:max-h-[560px]">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
            <History className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-900">Este ticket aun no registra movimientos.</p>
          </div>
        ) : (
          <div className="max-h-[54vh] min-h-[260px] overflow-y-auto pr-2 xl:max-h-[560px]" tabIndex={0}>
            <ol className="relative space-y-4 before:absolute before:left-3 before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-slate-200">
              {items.map((item) => {
                const change = formatChange(item);

                return (
                  <li key={item.id} className="relative pl-9">
                    <span className="absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500">
                      <History className="h-3.5 w-3.5" />
                    </span>
                    <div className="rounded-md border border-slate-200 bg-white px-4 py-3 shadow-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="slate">{item.tipoEvento}</Badge>
                        <span className="text-xs text-slate-500">{formatDate(item.fecha)}</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-950">{item.descripcion}</p>
                      <p className="mt-1 text-xs text-slate-500">{item.usuario ?? "Sistema"}</p>
                      {change ? <p className="mt-2 text-xs font-medium text-slate-600">{change}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
