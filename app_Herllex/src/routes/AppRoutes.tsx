import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AdminLayout from "../layouts/AdminLayout";
import ClientLayout from "../layouts/ClientLayout";
import TechnicianLayout from "../layouts/TechnicianLayout";
import SupervisorLayout from "../layouts/SupervisorLayout";
import Login from "../pages/auth/Login";
import RequiredPasswordChange from "../pages/auth/RequiredPasswordChange";
import AdminClients from "../pages/admin/AdminClients";
import AdminAudit from "../pages/admin/AdminAudit";
import AdminNotifications from "../pages/admin/AdminNotifications";
import AdminReports from "../pages/admin/AdminReports";
import AdminProfile from "../pages/admin/AdminProfile";
import AdminSystems from "../pages/admin/AdminSystems";
import AdminTicketDetail from "../pages/admin/AdminTicketDetail";
import AdminTickets from "../pages/admin/AdminTickets";
import AdminUsers from "../pages/admin/AdminUsers";
import ClientNotifications from "../pages/cliente/ClientNotifications";
import ClientProfile from "../pages/cliente/ClientProfile";
import ClientTicketDetail from "../pages/cliente/ClientTicketDetail";
import ClientTickets from "../pages/cliente/ClientTickets";
import NewTicket from "../pages/cliente/NewTicket";
import TechnicianHistory from "../pages/tecnico/TechnicianHistory";
import TechnicianNotifications from "../pages/tecnico/TechnicianNotifications";
import TechnicianProfile from "../pages/tecnico/TechnicianProfile";
import TechnicianTicketDetail from "../pages/tecnico/TechnicianTicketDetail";
import TechnicianTickets from "../pages/tecnico/TechnicianTickets";
import OperationalDashboard from "../pages/shared/OperationalDashboard";
import SupervisorNotifications from "../pages/supervisor/SupervisorNotifications";
import SupervisorProfile from "../pages/supervisor/SupervisorProfile";
import SupervisorTicketDetail from "../pages/supervisor/SupervisorTicketDetail";
import SupervisorTickets from "../pages/supervisor/SupervisorTickets";
import ReportsPage from "../pages/shared/ReportsPage";
import type { UserRole } from "../types/user";

const dashboardByRole: Record<UserRole, string> = {
  cliente: "/cliente/dashboard",
  tecnico: "/tecnico/dashboard",
  supervisor: "/supervisor/dashboard",
  admin: "/admin/dashboard",
};

function AuthLoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-sm font-medium text-slate-500">
      Validando sesion...
    </main>
  );
}

function SessionConnectionError() {
  const { retrySession, logout } = useAuth();
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <section role="alert" className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-soft">
        <h1 className="text-lg font-semibold text-slate-950">No pudimos verificar tu sesión</h1>
        <p className="mt-2 text-sm text-slate-600">
          No se pudo comprobar tu acceso con el servidor. Tu sesión sigue guardada. Inténtalo de nuevo en un momento.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="focus-ring rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700" onClick={() => void retrySession()}>
            Reintentar
          </button>
          <button type="button" className="focus-ring rounded-md border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </section>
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
  const { sessionError, isLoading } = useAuth();
  if (sessionError && !isLoading) return <SessionConnectionError />;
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
        <Route path="dashboard" element={<OperationalDashboard role="cliente" />} />
        <Route path="tickets" element={<ClientTickets />} />
        <Route path="tickets/nuevo" element={<NewTicket />} />
        <Route path="tickets/:id" element={<ClientTicketDetail />} />
        <Route path="reportes" element={<ReportsPage role="cliente" />} />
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
        <Route path="dashboard" element={<OperationalDashboard role="tecnico" />} />
        <Route path="tickets" element={<TechnicianTickets />} />
        <Route path="tickets/:id" element={<TechnicianTicketDetail />} />
        <Route path="reportes" element={<ReportsPage role="tecnico" />} />
        <Route path="notificaciones" element={<TechnicianNotifications />} />
        <Route path="historial" element={<TechnicianHistory />} />
        <Route path="perfil" element={<TechnicianProfile />} />
      </Route>
      <Route
        path="/supervisor"
        element={
          <ProtectedRoute role="supervisor">
            <SupervisorLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/supervisor/dashboard" replace />} />
        <Route path="dashboard" element={<OperationalDashboard role="supervisor" />} />
        <Route path="tickets" element={<SupervisorTickets />} />
        <Route path="tickets/:id" element={<SupervisorTicketDetail />} />
        <Route path="reportes" element={<ReportsPage role="supervisor" />} />
        <Route path="notificaciones" element={<SupervisorNotifications />} />
        <Route path="perfil" element={<SupervisorProfile />} />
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
        <Route path="dashboard" element={<OperationalDashboard role="admin" />} />
        <Route path="tickets" element={<AdminTickets />} />
        <Route path="tickets/nuevo" element={<NewTicket />} />
        <Route path="tickets/:id" element={<AdminTicketDetail />} />
        <Route path="clientes" element={<AdminClients />} />
        <Route path="sistemas" element={<AdminSystems />} />
        <Route path="usuarios" element={<AdminUsers />} />
        <Route path="auditoria" element={<AdminAudit />} />
        <Route path="reportes" element={<AdminReports />} />
        <Route path="notificaciones" element={<AdminNotifications />} />
        <Route path="perfil" element={<AdminProfile />} />
        <Route path="configuracion" element={<Navigate to="/admin/perfil" replace />} />
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
