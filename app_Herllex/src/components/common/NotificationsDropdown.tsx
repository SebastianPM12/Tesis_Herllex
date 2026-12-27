import { Bell, CheckCheck, ExternalLink, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
import { formatDate } from "../../utils/formatters";
import { cn } from "../../utils/classNames";
import { Button } from "./Button";

const roleBase = {
  cliente: "/cliente",
  tecnico: "/tecnico",
  supervisor: "/supervisor",
  admin: "/admin",
};

export function NotificationsDropdown() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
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

  const unreadCount = useMemo(() => notifications.filter((notification) => !notification.leida).length, [notifications]);
  const base = user ? roleBase[user.rol] : "/login";

  const handleRead = async (notification: AppNotification, openTicket = false) => {
    if (!user) return;

    try {
      if (!notification.leida) {
        const updated = await markNotificationAsRead(notification.id);
        setNotifications((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        emitNotificationsChanged();
      }
      if (openTicket && notification.ticketId) {
        navigate(`${base}/tickets/${notification.ticketId}`);
        setOpen(false);
      }
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "No se pudo actualizar la notificacion."));
    }
  };

  const handleReadAll = async () => {
    if (!user) return;
    try {
      await markAllNotificationsAsRead();
      setNotifications((current) => current.map((notification) => ({ ...notification, leida: true })));
      emitNotificationsChanged();
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, "No se pudieron actualizar las notificaciones."));
    }
  };

  return (
    <div className="relative">
      <Button
        aria-expanded={open}
        aria-label="Notificaciones"
        icon={<Bell className="h-4 w-4" />}
        size="icon"
        type="button"
        variant="secondary"
        onClick={() => { if (!open) loadNotifications(); setOpen((current) => !current); }}
      />
      {unreadCount > 0 ? (
        <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-xs font-semibold text-white">
          {unreadCount}
        </span>
      ) : null}

      {open ? (
        <div className="fixed inset-x-4 top-16 z-40 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[calc(100vw-2rem)] sm:max-w-sm">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-950">Notificaciones</p>
              <p className="text-xs text-slate-500">{loading ? "Cargando..." : `${unreadCount} sin leer`}</p>
            </div>
            <Button
              icon={<CheckCheck className="h-4 w-4" />}
              size="sm"
              type="button"
              variant="ghost"
              onClick={handleReadAll}
              disabled={unreadCount === 0 || loading}
            >
              Marcar todas
            </Button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando notificaciones
              </div>
            ) : errorMessage ? (
              <div className="px-4 py-6 text-sm leading-6 text-rose-700">{errorMessage}</div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">No tienes notificaciones.</div>
            ) : (
              notifications.slice(0, 5).map((notification) => (
                <article
                  key={notification.id}
                  className={cn("border-b border-slate-100 px-4 py-3 last:border-b-0", !notification.leida && "bg-blue-50/60")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-950">{notification.titulo}</p>
                      <p className="mt-1 text-sm leading-5 text-slate-600">{notification.mensaje}</p>
                      <p className="mt-2 text-xs text-slate-400">{formatDate(notification.fechaCreacion)}</p>
                    </div>
                    {!notification.leida ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" /> : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!notification.leida ? (
                      <Button size="sm" type="button" variant="secondary" onClick={() => handleRead(notification)}>
                        Marcar leida
                      </Button>
                    ) : null}
                    {notification.ticketId ? (
                      <Button
                        icon={<ExternalLink className="h-4 w-4" />}
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => handleRead(notification, true)}
                      >
                        Abrir ticket
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </div>
          <div className="border-t border-slate-100 p-3">
            <Link className="block rounded-md px-3 py-2 text-center text-sm font-semibold text-blue-700 hover:bg-blue-50" to={`${base}/notificaciones`} onClick={() => setOpen(false)}>
              Ver todas
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
