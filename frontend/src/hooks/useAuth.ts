import { createContext, useContext } from "react";
import type { CurrentAgent } from "@/types/auth";
import type { AgentPermission } from "@/types/settings";

export interface AuthContextValue {
  // undefined while the app is still asking the backend who is logged in.
  agent: CurrentAgent | null | undefined;
  login: (email: string, password: string) => Promise<CurrentAgent>;
  acceptInvite: (token: string, password: string) => Promise<CurrentAgent>;
  logout: () => Promise<void>;
  /** Ask the backend again, e.g. after an admin changed their own role or name. */
  refresh: () => Promise<void>;
  /** Admins can do everything; agents what their role allows. False when logged out. */
  can: (permission: AgentPermission) => boolean;
}

// Filled in by AuthProvider (context/AuthContext.tsx).
export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
