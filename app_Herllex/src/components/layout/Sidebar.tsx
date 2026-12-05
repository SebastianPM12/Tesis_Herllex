import type { LucideIcon } from "lucide-react";
import { LifeBuoy, LogOut, Settings, UserCircle, X } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { cn } from "../../utils/classNames";
import { Button } from "../common/Button";
import { useToast } from "../common/ToastProvider";

export interface SidebarItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

interface SidebarProps {
  items: SidebarItem[];
  bottomLabel: string;
  bottomTo?: string;
  onClose?: () => void;
}

export function Sidebar({ items, bottomLabel, bottomTo, onClose }: SidebarProps) {
  const { logout, user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    notify({ type: "success", title: "Sesion cerrada", message: "Puedes ingresar nuevamente cuando lo necesites." });
    navigate("/login", { replace: true });
  };

  return (
    <aside className="flex h-full w-[min(18rem,100vw)] flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-600 text-white">
            <LifeBuoy className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-semibold text-slate-950">Herlles Support</p>
            <p className="text-xs text-slate-500">Mesa de ayuda</p>
          </div>
        </div>
        {onClose ? (
          <Button aria-label="Cerrar menu" icon={<X className="h-4 w-4" />} onClick={onClose} size="icon" type="button" variant="ghost" />
        ) : null}
      </div>

      <div className="px-4 py-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="truncate text-sm font-semibold text-slate-950">{user?.nombre}</p>
          <p className="truncate text-xs text-slate-500">{user?.correo}</p>
        </div>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition",
                  isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-slate-100 p-3">
        {bottomTo ? (
          <NavLink
            to={bottomTo}
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                "flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium transition",
                isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
              )
            }
          >
            {bottomLabel === "Configuracion" ? <Settings className="h-4 w-4" /> : <UserCircle className="h-4 w-4" />}
            <span>{bottomLabel}</span>
          </NavLink>
        ) : (
          <button
            className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
            type="button"
            onClick={() => notify({ type: "info", title: bottomLabel, message: "Vista disponible." })}
          >
            {bottomLabel === "Configuracion" ? <Settings className="h-4 w-4" /> : <UserCircle className="h-4 w-4" />}
            <span>{bottomLabel}</span>
          </button>
        )}
        <button
          className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
          type="button"
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar sesion</span>
        </button>
      </div>
    </aside>
  );
}
