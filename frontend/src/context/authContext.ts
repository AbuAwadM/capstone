import { createContext } from "react";
import type { User } from "@/api/auth";

// checking: a saved token is being verified with the server.
export type AuthStatus = "checking" | "authenticated" | "anonymous";

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  /** Throws ApiError (401) for a wrong email or password. */
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
