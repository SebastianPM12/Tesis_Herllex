import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AdminLayout from "../layouts/AdminLayout";
import ClientLayout from "../layouts/ClientLayout";
import TechnicianLayout from "../layouts/TechnicianLayout";
import Login from "../pages/auth/Login";
import RequiredPasswordChange from "../pages/auth/RequiredPasswordChange";
import AdminClients from "../pages/admin/AdminClients";
import AdminDashboard from "../pages/admin/AdminDashboard";
import AdminModules from "../pages/admin/AdminModules";
import AdminNotifications from "../pages/admin/AdminNotifications";
import AdminReports from "../pages/admin/AdminReports";
import AdminProfile from "../pages/admin/AdminProfile";
import AdminSystems from "../pages/admin/AdminSystems";
import AdminTicketDetail from "../pages/admin/AdminTicketDetail";
import AdminTickets from "../pages/admin/AdminTickets";
import AdminUsers from "../pages/admin/AdminUsers";
import ClientDashboard from "../pages/cliente/ClientDashboard";
import ClientNotifications from "../pages/cliente/ClientNotifications";
import ClientProfile from "../pages/cliente/ClientProfile";
import ClientTicketDetail from "../pages/cliente/ClientTicketDetail";
import ClientTickets from "../pages/cliente/ClientTickets";
import NewTicket from "../pages/cliente/NewTicket";
import TechnicianDashboard from "../pages/tecnico/TechnicianDashboard";
import TechnicianHistory from "../pages/tecnico/TechnicianHistory";
import TechnicianNotifications from "../pages/tecnico/TechnicianNotifications";
import TechnicianProfile from "../pages/tecnico/TechnicianProfile";
import TechnicianTicketDetail from "../pages/tecnico/TechnicianTicketDetail";
import TechnicianTickets from "../pages/tecnico/TechnicianTickets";
import type { UserRole } from "../types/user";

const dashboardByRole: Record<UserRole, string> = {
  cliente: "/cliente/dashboard",
  tecnico: "/tecnico/dashboard",
  admin: "/admin/dashboard",
};

function AuthLoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-sm font-medium text-slate-500">
      Validando sesion...
    </main>
  );
}

function ProtectedRoute({ children, role }: { children: React.ReactNode; role: UserRole }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AuthLoadingScreen />;

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user?.debeCambiarPassword) {
    return <Navigate to="/cambiar-password" replace />;
  }

  if (user?.rol !== role) {
    return <Navigate to={user ? dashboardByRole[user.rol] : "/login"} replace />;
  }

  return children;
}

function HomeRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <AuthLoadingScreen />;
  if (user?.debeCambiarPassword) return <Navigate to="/cambiar-password" replace />;
  if (user) return <Navigate to={dashboardByRole[user.rol]} replace />;
  return <Navigate to="/login" replace />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/cambiar-password" element={<RequiredPasswordChange />} />
      <Route
        path="/cliente"
        element={
          <ProtectedRoute role="cliente">
            <ClientLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/cliente/dashboard" replace />} />
        <Route path="dashboard" element={<ClientDashboard />} />
        <Route path="tickets" element={<ClientTickets />} />
        <Route path="tickets/nuevo" element={<NewTicket />} />
        <Route path="tickets/:id" element={<ClientTicketDetail />} />
        <Route path="notificaciones" element={<ClientNotifications />} />
        <Route path="perfil" element={<ClientProfile />} />
      </Route>
      <Route
        path="/tecnico"
        element={
          <ProtectedRoute role="tecnico">
            <TechnicianLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/tecnico/dashboard" replace />} />
        <Route path="dashboard" element={<TechnicianDashboard />} />
        <Route path="tickets" element={<TechnicianTickets />} />
        <Route path="tickets/:id" element={<TechnicianTicketDetail />} />
        <Route path="notificaciones" element={<TechnicianNotifications />} />
        <Route path="historial" element={<TechnicianHistory />} />
        <Route path="perfil" element={<TechnicianProfile />} />
      </Route>
      <Route
        path="/admin"
        element={
          <ProtectedRoute role="admin">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="tickets" element={<AdminTickets />} />
        <Route path="tickets/:id" element={<AdminTicketDetail />} />
        <Route path="clientes" element={<AdminClients />} />
        <Route path="sistemas" element={<AdminSystems />} />
        <Route path="modulos" element={<AdminModules />} />
        <Route path="usuarios" element={<AdminUsers />} />
        <Route path="reportes" element={<AdminReports />} />
        <Route path="notificaciones" element={<AdminNotifications />} />
        <Route path="perfil" element={<AdminProfile />} />
        <Route path="configuracion" element={<Navigate to="/admin/perfil" replace />} />
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
