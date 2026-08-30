import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Card, CardBody, CardHeader } from "../../components/common/Card";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageHeader } from "../../components/common/PageHeader";
import { Skeleton } from "../../components/common/Skeleton";
import { useToast } from "../../components/common/ToastProvider";
import { useAuth } from "../../context/AuthContext";
import {
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "../../services/api";
import type { Notification as AppNotification } from "../../types/notification";
import { cn } from "../../utils/classNames";

type Filter = "todas" | "no-leidas" | "leidas";

const roleBase = {
  cliente: "/cliente",
  tecnico: "/tecnico",
  admin: "/admin",
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("todas");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadNotifications = () => {
    if (!user) return;
    setLoading(true);
    setError(false);
    getNotifications(user.id)
      .then(setNotifications)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadNotifications();
  }, [user?.id]);

  const filtered = useMemo(() => {
    if (filter === "no-leidas") return notifications.filter((notification) => !notification.leida);
    if (filter === "leidas") return notifications.filter((notification) => notification.leida);
    return notifications;
  }, [filter, notifications]);

  const unreadCount = notifications.filter((notification) => !notification.leida).length;
  const base = user ? roleBase[user.rol] : "/login";

  const handleRead = async (notification: AppNotification, openTicket = false) => {
    if (!user) return;
    const response = await markNotificationAsRead(user.id, notification.id);
    setNotifications(response);
    if (openTicket) navigate(`${base}/tickets/${notification.ticketId}`);
  };

  const handleReadAll = async () => {
    if (!user) return;
    const response = await markAllNotificationsAsRead(user.id);
    setNotifications(response);
    notify({ type: "success", title: "Notificaciones actualizadas", message: "Todas quedaron marcadas como leidas." });
  };

  if (error) return <ErrorState onRetry={loadNotifications} />;

  return (
    <div>
      <PageHeader
        title="Notificaciones"
        description="Avisos internos de tickets, asignaciones, respuestas y cambios de estado."
        action={
          <Button icon={<CheckCheck className="h-4 w-4" />} type="button" variant="secondary" disabled={unreadCount === 0} onClick={handleReadAll}>
            Marcar todas como leidas
          </Button>
        }
      />

      <Card>
        <CardHeader title="Centro de notificaciones" description={`${unreadCount} notificaciones sin leer`} />
        <CardBody>
          <div className="flex flex-wrap gap-2">
            <Tab active={filter === "todas"} onClick={() => setFilter("todas")}>Todas</Tab>
            <Tab active={filter === "no-leidas"} onClick={() => setFilter("no-leidas")}>No leidas</Tab>
            <Tab active={filter === "leidas"} onClick={() => setFilter("leidas")}>Leidas</Tab>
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
            <EmptyState title="Sin notificaciones" description="No hay avisos para el filtro seleccionado." icon={Bell} />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((notification) => (
              <article key={notification.id} className={cn("px-5 py-4", !notification.leida && "bg-blue-50/50")}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-950">{notification.titulo}</h2>
                      <Badge tone={notification.leida ? "slate" : "blue"}>{notification.leida ? "Leida" : "No leida"}</Badge>
                      <Badge tone="violet">{notification.tipo}</Badge>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{notification.mensaje}</p>
                    <p className="mt-1 text-xs text-slate-400">{notification.fecha}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button size="sm" type="button" variant="secondary" onClick={() => handleRead(notification)}>
                      Marcar leida
                    </Button>
                    <Button icon={<ExternalLink className="h-4 w-4" />} size="sm" type="button" onClick={() => handleRead(notification, true)}>
                      Abrir ticket
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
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

