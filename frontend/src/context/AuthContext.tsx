import { useCallback, useEffect, useMemo, useState } from "react";
import * as authApi from "@/api/auth";
import { setUnauthorizedHandler } from "@/api/client";
import { AuthContext, type AuthContextValue } from "@/hooks/useAuth";
import type { CurrentAgent } from "@/types/auth";
import type { AgentPermission } from "@/types/settings";

// How long to wait for /api/auth/me on start before showing the login page.
const ME_TIMEOUT_MS = 10_000;

// Knows who is logged in. The login itself is an httpOnly cookie the browser keeps,
// so on start the app asks the backend (/api/auth/me) instead of reading storage.
function AuthProvider({ children }: { children: React.ReactNode }) {
  const [agent, setAgent] = useState<CurrentAgent | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    // A backend that never answers mustn't leave the app on "Loading…" forever.
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(ME_TIMEOUT_MS)]);
    authApi
      .fetchMe(signal)
      .then(setAgent)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // Backend unreachable or too slow: show the login page, which reports the error on submit.
        console.error(error);
        setAgent(null);
      });
    return () => controller.abort();
  }, []);

  // Any request answered 401 means the login expired or was taken away.
  useEffect(() => {
    setUnauthorizedHandler(() => setAgent(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const loggedIn = await authApi.login(email, password);
    setAgent(loggedIn);
    return loggedIn;
  }, []);

  const acceptInvite = useCallback(async (token: string, password: string) => {
    const loggedIn = await authApi.acceptInvite(token, password);
    setAgent(loggedIn);
    return loggedIn;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      // Even if the request failed, don't keep showing the dashboard.
      setAgent(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    setAgent(await authApi.fetchMe());
  }, []);

  const can = useCallback(
    (permission: AgentPermission) => Boolean(agent?.permissions.includes(permission)),
    [agent],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ agent, login, acceptInvite, logout, refresh, can }),
    [agent, login, acceptInvite, logout, refresh, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
