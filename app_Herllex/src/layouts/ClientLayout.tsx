import { Bell, FilePlus2, LayoutDashboard, Ticket } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "../components/layout/Sidebar";
import type { SidebarItem } from "../components/layout/Sidebar";
import { Topbar } from "../components/layout/Topbar";

const clientItems: SidebarItem[] = [
  { label: "Dashboard", to: "/cliente/dashboard", icon: LayoutDashboard },
  { label: "Mis tickets", to: "/cliente/tickets", icon: Ticket },
  { label: "Nuevo ticket", to: "/cliente/tickets/nuevo", icon: FilePlus2 },
  { label: "Notificaciones", to: "/cliente/notificaciones", icon: Bell },
];

export default function ClientLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        <Sidebar items={clientItems} bottomLabel="Mi perfil" bottomTo="/cliente/perfil" />
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/40" type="button" aria-label="Cerrar menu" onClick={() => setOpen(false)} />
          <div className="relative h-full">
            <Sidebar items={clientItems} bottomLabel="Mi perfil" bottomTo="/cliente/perfil" onClose={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
      <div className="lg:pl-72">
        <Topbar onMenuClick={() => setOpen(true)} />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
