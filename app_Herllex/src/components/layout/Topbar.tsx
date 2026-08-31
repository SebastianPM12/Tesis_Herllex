import { Menu } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common/Button";
import { NotificationsDropdown } from "../common/NotificationsDropdown";

interface TopbarProps {
  onMenuClick: () => void;
}

export function Topbar({ onMenuClick }: TopbarProps) {
  const { user } = useAuth();
  const roleLabel = user?.rol === "cliente" ? "Cliente" : user?.rol === "tecnico" ? "Tecnico" : "Administrador";
  const initials = user?.nombre
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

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
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-slate-950">{user?.nombre}</p>
            <p className="text-xs text-slate-500">{roleLabel}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-900 text-sm font-semibold text-white">
            {initials}
          </div>
        </div>
      </div>
    </header>
  );
}