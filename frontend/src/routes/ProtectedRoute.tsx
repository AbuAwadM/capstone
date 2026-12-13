import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { canOpen, homePath } from "./access";
import { PATHS } from "./paths";

// Wraps every page that needs a login.
// - Still checking who is logged in: a blank screen (it takes one quick request).
// - Not logged in: to the login page, which brings them back here afterwards.
// - Logged in but not allowed on this page: to their home page.
function ProtectedRoute() {
  const { agent } = useAuth();
  const location = useLocation();

  if (agent === undefined) {
    return (
      <div className="flex items-center justify-center h-screen text-sm text-gray-500 bg-gray-50">
        Loading…
      </div>
    );
  }
  if (agent === null) {
    return <Navigate to={PATHS.login} replace state={{ from: location }} />;
  }
  if (!canOpen(agent, location.pathname)) {
    return <Navigate to={homePath(agent)} replace />;
  }
  return <Outlet />;
}

export default ProtectedRoute;
