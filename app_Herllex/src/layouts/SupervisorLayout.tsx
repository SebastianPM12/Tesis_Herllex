import { BarChart3, Bell, LayoutDashboard, Tickets } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar, type SidebarItem } from "../components/layout/Sidebar";
import { Topbar } from "../components/layout/Topbar";

const supervisorItems: SidebarItem[] = [
  { label: "Dashboard", to: "/supervisor/dashboard", icon: LayoutDashboard },
  { label: "Tickets", to: "/supervisor/tickets", icon: Tickets },
  { label: "Reportes", to: "/supervisor/reportes", icon: BarChart3 },
  { label: "Notificaciones", to: "/supervisor/notificaciones", icon: Bell },
];

export default function SupervisorLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        <Sidebar items={supervisorItems} bottomLabel="Mi perfil" bottomTo="/supervisor/perfil" />
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/40" type="button" aria-label="Cerrar menu" onClick={() => setOpen(false)} />
          <div className="relative h-full">
            <Sidebar items={supervisorItems} bottomLabel="Mi perfil" bottomTo="/supervisor/perfil" onClose={() => setOpen(false)} />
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
