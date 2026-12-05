import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchMe, login as loginRequest, type User } from "@/api/auth";
import { setAuthToken, setUnauthorizedHandler } from "@/api/client";
import { AuthContext, type AuthStatus } from "./authContext";

// The login token is kept in localStorage so a refresh doesn't log you out.
const TOKEN_KEY = "omnishop.token";

function readSavedToken(): string | null {
  const token = localStorage.getItem(TOKEN_KEY);
  // Set before any page renders, so its first request already carries the token.
  setAuthToken(token);
  return token;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readSavedToken);
  const [user, setUser] = useState<User | null>(null);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await loginRequest(email, password);
    localStorage.setItem(TOKEN_KEY, response.access_token);
    setAuthToken(response.access_token);
    setToken(response.access_token);
    setUser(response.user);
  }, []);

  // Any request rejected with 401 (expired token, deactivated user) logs out.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // A token saved from an earlier visit: check it's still valid and load the user.
  const needsCheck = token !== null && user === null;
  useEffect(() => {
    if (!needsCheck) return;
    const controller = new AbortController();
    fetchMe(controller.signal)
      .then(setUser)
      .catch(() => {
        // 401 already logged out; other errors (server asleep, offline) also
        // end at the login page rather than a page that can't load anything.
        if (!controller.signal.aborted) logout();
      });
    return () => controller.abort();
  }, [needsCheck, logout]);

  const status: AuthStatus = token === null ? "anonymous" : user ? "authenticated" : "checking";
  const value = useMemo(() => ({ user, status, login, logout }), [user, status, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
