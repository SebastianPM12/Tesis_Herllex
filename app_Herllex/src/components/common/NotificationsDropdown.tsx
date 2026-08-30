import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "../../services/api";
import type { Notification as AppNotification } from "../../types/notification";
import { cn } from "../../utils/classNames";
import { Button } from "./Button";

const roleBase = {
  cliente: "/cliente",
  tecnico: "/tecnico",
  admin: "/admin",
};

export function NotificationsDropdown() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!user) return;
    getNotifications(user.id).then(setNotifications);
  }, [user]);

  const unreadCount = useMemo(() => notifications.filter((notification) => !notification.leida).length, [notifications]);
  const base = user ? roleBase[user.rol] : "/login";

  const handleRead = async (notification: AppNotification, openTicket = false) => {
    if (!user) return;
    const response = await markNotificationAsRead(user.id, notification.id);
    setNotifications(response);
    if (openTicket) {
      navigate(`${base}/tickets/${notification.ticketId}`);
      setOpen(false);
    }
  };

  const handleReadAll = async () => {
    if (!user) return;
    const response = await markAllNotificationsAsRead(user.id);
    setNotifications(response);
  };

  return (
    <div className="relative">
      <Button
        aria-label="Notificaciones"
        icon={<Bell className="h-4 w-4" />}
        size="icon"
        type="button"
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
      />
      {unreadCount > 0 ? (
        <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-xs font-semibold text-white">
          {unreadCount}
        </span>
      ) : null}

      {open ? (
        <div className="absolute right-0 top-11 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-950">Notificaciones</p>
              <p className="text-xs text-slate-500">{unreadCount} sin leer</p>
            </div>
            <Button
              icon={<CheckCheck className="h-4 w-4" />}
              size="sm"
              type="button"
              variant="ghost"
              onClick={handleReadAll}
              disabled={unreadCount === 0}
            >
              Marcar todas
            </Button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.slice(0, 5).map((notification) => (
              <article
                key={notification.id}
                className={cn("border-b border-slate-100 px-4 py-3 last:border-b-0", !notification.leida && "bg-blue-50/60")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-950">{notification.titulo}</p>
                    <p className="mt-1 text-sm leading-5 text-slate-600">{notification.mensaje}</p>
                    <p className="mt-2 text-xs text-slate-400">{notification.fecha}</p>
                  </div>
                  {!notification.leida ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" /> : null}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" type="button" variant="secondary" onClick={() => handleRead(notification)}>
                    Marcar leida
                  </Button>
                  <Button
                    icon={<ExternalLink className="h-4 w-4" />}
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={() => handleRead(notification, true)}
                  >
                    Abrir ticket
                  </Button>
                </div>
              </article>
            ))}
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
