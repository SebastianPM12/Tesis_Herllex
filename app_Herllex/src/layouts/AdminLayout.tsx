import { BarChart3, Bell, Building2, LayoutDashboard, Puzzle, Settings2, Ticket, UsersRound } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "../components/layout/Sidebar";
import type { SidebarItem } from "../components/layout/Sidebar";
import { Topbar } from "../components/layout/Topbar";

const adminItems: SidebarItem[] = [
  { label: "Dashboard", to: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Tickets", to: "/admin/tickets", icon: Ticket },
  { label: "Clientes", to: "/admin/clientes", icon: Building2 },
  { label: "Sistemas", to: "/admin/sistemas", icon: Settings2 },
  { label: "Modulos", to: "/admin/modulos", icon: Puzzle },
  { label: "Usuarios", to: "/admin/usuarios", icon: UsersRound },
  { label: "Reportes", to: "/admin/reportes", icon: BarChart3 },
  { label: "Notificaciones", to: "/admin/notificaciones", icon: Bell },
];

export default function AdminLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        <Sidebar items={adminItems} bottomLabel="Mi perfil" bottomTo="/admin/perfil" />
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/40" type="button" aria-label="Cerrar menu" onClick={() => setOpen(false)} />
          <div className="relative h-full">
            <Sidebar items={adminItems} bottomLabel="Mi perfil" bottomTo="/admin/perfil" onClose={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
      <div className="lg:pl-72">
        <Topbar onMenuClick={() => setOpen(true)} />
        <main className="w-full px-4 py-5 sm:px-5 lg:px-6 xl:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
