import { useState, type ReactNode } from "react";
import type { AuthUser } from "@/types/auth";
import { AuthContext } from "./AuthContext";

// Kept for the browser tab's lifetime so a refresh doesn't log the user out.
// TODO: replace with the backend's session/token once auth endpoints exist.
const STORAGE_KEY = "omnishop.user";

function readStoredUser(): AuthUser | null {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(readStoredUser);

  function login(nextUser: AuthUser) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }

  function logout() {
    sessionStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }

  return <AuthContext value={{ user, login, logout }}>{children}</AuthContext>;
}
