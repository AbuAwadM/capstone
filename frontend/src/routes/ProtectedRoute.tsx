import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "./paths";

/** Sends signed-out users to the login page, remembering where they were going. */
export default function ProtectedRoute() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to={PATHS.login} replace state={{ from: location }} />;
  }
  return <Outlet />;
}
