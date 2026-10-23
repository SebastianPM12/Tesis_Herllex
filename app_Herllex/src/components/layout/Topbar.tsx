import { ChevronDown, LogOut, Menu, UserCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { cn } from "../../utils/classNames";
import { Button } from "../common/Button";
import { NotificationsDropdown } from "../common/NotificationsDropdown";
import { useToast } from "../common/ToastProvider";

interface TopbarProps {
  onMenuClick: () => void;
}

const roleBase = {
  cliente: "/cliente",
  tecnico: "/tecnico",
  supervisor: "/supervisor",
  admin: "/admin",
};

export function Topbar({ onMenuClick }: TopbarProps) {
  const { logout, user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const roleLabel = user?.rol === "cliente" ? "Cliente" : user?.rol === "tecnico" ? "Técnico" : user?.rol === "supervisor" ? "Supervisor Técnico" : "Administrador";
  const initials = user?.nombre
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const base = user ? roleBase[user.rol] : "/login";

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setOpen(false);
    notify({ type: "success", title: "Sesion cerrada", message: "Puedes ingresar nuevamente cuando lo necesites." });
    navigate("/login", { replace: true });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-6">
      <Button
        aria-label="Abrir menu"
        icon={<Menu className="h-5 w-5" />}
        onClick={onMenuClick}
        size="icon"
        type="button"
        variant="ghost"
        className="lg:hidden"
      />
      <div className="flex-1" />
      <div className="ml-auto flex items-center gap-3">
        <NotificationsDropdown />
        <div className="relative" ref={menuRef}>
          <button
            aria-expanded={open}
            className="focus-ring flex items-center gap-3 rounded-md px-2 py-1.5 text-left transition hover:bg-slate-100"
            type="button"
            onClick={() => setOpen((current) => !current)}
          >
            <div className="hidden text-right sm:block">
              <p className="max-w-44 truncate text-sm font-semibold text-slate-950">{user?.nombre}</p>
              <p className="text-xs text-slate-500">{roleLabel}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-900 text-sm font-semibold text-white">
              {initials}
            </div>
            <ChevronDown className={cn("hidden h-4 w-4 text-slate-400 transition sm:block", open && "rotate-180")} />
          </button>

          {open ? (
            <div className="absolute right-0 top-12 z-40 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="truncate text-sm font-semibold text-slate-950">{user?.nombre}</p>
                <p className="truncate text-xs text-slate-500">{user?.correo}</p>
              </div>
              <div className="p-2">
                <Link
                  className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-blue-50 hover:text-blue-700"
                  to={`${base}/perfil`}
                  onClick={() => setOpen(false)}
                >
                  <UserCircle className="h-4 w-4" />
                  Mi perfil
                </Link>
                <button
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
                  type="button"
                  onClick={handleLogout}
                >
                  <LogOut className="h-4 w-4" />
                  Cerrar sesion
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
