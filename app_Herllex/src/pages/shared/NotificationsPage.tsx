import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { useAuth } from "../../context/AuthContext";
import {
  emitNotificationsChanged,
  getApiErrorMessage,
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  notificationsChangedEvent,
} from "../../services/api";
import type { Notification as AppNotification } from "../../types/notification";
import { cn } from "../../utils/classNames";
import { formatDate } from "../../utils/formatters";

type Filter = "todas" | "no-leidas" | "leidas";

const roleBase = {
  cliente: "/cliente",
  tecnico: "/tecnico",
  supervisor: "/supervisor",
  admin: "/admin",
};

const pageSize = 10;
const notificationTypeLabels: Record<string, string> = {
  TICKET_ASIGNADO: "Asignación",
  TICKET_REASIGNADO: "Reasignación",
  CIERRE_AUTOMATICO: "Cierre automático",
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("todas");
  const [page, setPage] = useState(1);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadNotifications = useCallback((silent = false) => {
    if (!user) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    getNotifications()
      .then((items) => { setNotifications(items); setErrorMessage(null); })
      .catch((error) => setErrorMessage(getApiErrorMessage(error, "No se pudieron cargar las notificaciones.")))
      .finally(() => { if (!silent) setLoading(false); });
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const refresh = () => loadNotifications(true);
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener(notificationsChangedEvent, refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const timer = window.setInterval(refreshWhenVisible, 60_000);
    return () => {
      window.removeEventListener(notificationsChangedEvent, refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(timer);
    };
  }, [loadNotifications, user]);

  const filtered = useMemo(() => {
    if (filter === "no-leidas") return notifications.filter((notification) => !notification.leida);
    if (filter === "leidas") return notifications.filter((notification) => notification.leida);
    return notifications;
  }, [filter, notifications]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedNotifications = useMemo(() => {
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const unreadCount = notifications.filter((notification) => !notification.leida).length;
  const base = user ? roleBase[user.rol] : "/login";

  const handleRead = async (notification: AppNotification, openTicket = false) => {
    if (!user) return;
    try {
      if (!notification.leida) {
        const updated = await markNotificationAsRead(notification.id);
        setNotifications((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        emitNotificationsChanged();
      }
      if (openTicket && notification.ticketId) navigate(`${base}/tickets/${notification.ticketId}`);
    } catch (error) {
      notify({ type: "error", title: "No se pudo actualizar", message: getApiErrorMessage(error, "No se pudo actualizar la notificacion.") });
    }
  };

  const handleReadAll = async () => {
    if (!user) return;
    try {
      const result = await markAllNotificationsAsRead();
      setNotifications((current) => current.map((notification) => ({ ...notification, leida: true })));
      emitNotificationsChanged();
      notify({ type: "success", title: "Notificaciones actualizadas", message: `${result.actualizadas} notificaciones marcadas como leidas.` });
    } catch (error) {
      notify({ type: "error", title: "No se pudo actualizar", message: getApiErrorMessage(error, "No se pudieron actualizar las notificaciones.") });
    }
  };

  if (errorMessage) return <ErrorState message={errorMessage} onRetry={() => loadNotifications()} />;

  return (
    <div>
      <PageHeader
        title="Centro de notificaciones"
        description="Revisa avisos internos de tickets, respuestas, asignaciones y cambios de estado."
        action={
          <Button icon={<CheckCheck className="h-4 w-4" />} type="button" variant="secondary" disabled={unreadCount === 0 || loading} onClick={handleReadAll}>
            Marcar todas como leidas
          </Button>
        }
      />

      <Card>
        <CardHeader title="Centro de notificaciones" description={`${unreadCount} notificaciones sin leer`} />
        <CardBody>
          <div className="flex flex-wrap gap-2">
            <Tab active={filter === "todas"} onClick={() => {
              setFilter("todas");
              setPage(1);
            }}>Todas</Tab>
            <Tab active={filter === "no-leidas"} onClick={() => {
              setFilter("no-leidas");
              setPage(1);
            }}>No leidas</Tab>
            <Tab active={filter === "leidas"} onClick={() => {
              setFilter("leidas");
              setPage(1);
            }}>Leidas</Tab>
          </div>
        </CardBody>

        {loading ? (
          <div className="space-y-3 p-5 pt-0">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-24" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="Sin notificaciones" description="No tienes notificaciones para este filtro." icon={Bell} />
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
            {paginatedNotifications.map((notification) => (
              <article key={notification.id} className={cn("px-5 py-4", !notification.leida && "bg-blue-50/50")}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-950">{notification.titulo}</h2>
                      <Badge tone={notification.leida ? "slate" : "blue"}>{notification.leida ? "Leida" : "No leida"}</Badge>
                      <Badge tone="violet">{notificationTypeLabels[notification.tipo] ?? notification.tipo.replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{notification.mensaje}</p>
                    <p className="mt-1 text-xs text-slate-400">{formatDate(notification.fechaCreacion)}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!notification.leida ? (
                      <Button size="sm" type="button" variant="secondary" onClick={() => handleRead(notification)}>
                        Marcar leida
                      </Button>
                    ) : null}
                    {notification.ticketId ? (
                      <Button icon={<ExternalLink className="h-4 w-4" />} size="sm" type="button" onClick={() => handleRead(notification, true)}>
                        Abrir ticket
                      </Button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
            </div>
            <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function Tab({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      className={cn(
        "focus-ring h-9 rounded-md px-4 text-sm font-semibold transition",
        active ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
      )}
      type="button"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
