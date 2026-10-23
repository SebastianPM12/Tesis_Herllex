import { BarChart3, Bell, History, LayoutDashboard, TicketCheck } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "../components/layout/Sidebar";
import type { SidebarItem } from "../components/layout/Sidebar";
import { Topbar } from "../components/layout/Topbar";

const technicianItems: SidebarItem[] = [
  { label: "Dashboard", to: "/tecnico/dashboard", icon: LayoutDashboard },
  { label: "Mis tickets", to: "/tecnico/tickets", icon: TicketCheck },
  { label: "Reportes", to: "/tecnico/reportes", icon: BarChart3 },
  { label: "Notificaciones", to: "/tecnico/notificaciones", icon: Bell },
  { label: "Historial", to: "/tecnico/historial", icon: History },
];

export default function TechnicianLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        <Sidebar items={technicianItems} bottomLabel="Mi perfil" bottomTo="/tecnico/perfil" />
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/40" type="button" aria-label="Cerrar menu" onClick={() => setOpen(false)} />
          <div className="relative h-full">
            <Sidebar items={technicianItems} bottomLabel="Mi perfil" bottomTo="/tecnico/perfil" onClose={() => setOpen(false)} />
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
