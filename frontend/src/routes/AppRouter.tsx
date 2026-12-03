import { lazy } from "react";
import { Routes, Route, Navigate } from "react-router";
import { PATHS } from "./paths";
import ProtectedRoute from "./ProtectedRoute";
import MainLayout from "../components/layout/MainLayout";
import LoginPage from "../pages/Login";

// Each signed-in page is its own chunk, so the first load only downloads the shell and the current page.
const DashboardPage = lazy(() => import("../pages/Dashboard"));
const AgentConsolePage = lazy(() => import("../pages/AgentConsole"));
const ProductsPage = lazy(() => import("../pages/Products"));
const OrdersPage = lazy(() => import("../pages/Orders"));
const CustomersPage = lazy(() => import("../pages/Customers"));
const AgentsPage = lazy(() => import("../pages/Agents"));
const SettingsPage = lazy(() => import("../pages/Settings"));
const NotFoundPage = lazy(() => import("../pages/NotFound"));

function AppRouter() {
  return (
    <Routes>
      <Route path={PATHS.login} element={<LoginPage />} />

      {/* Signed-in pages share the MainLayout (Sidebar + Outlet). */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route index element={<Navigate to={PATHS.dashboard} replace />} />
          <Route path={PATHS.dashboard} element={<DashboardPage />} />
          <Route path={PATHS.agentConsole} element={<AgentConsolePage />} />
          <Route path={PATHS.products} element={<ProductsPage />} />
          <Route path={PATHS.orders} element={<OrdersPage />} />
          <Route path={PATHS.customers} element={<CustomersPage />} />
          <Route path={PATHS.agents} element={<AgentsPage />} />
          <Route path={PATHS.settings} element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default AppRouter;
