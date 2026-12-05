// Types mirror backend/modules/auth/schemas.py.
import { apiFetch } from "./client";

export type Role = "admin" | "agent";

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number; // seconds
  user: User;
}

export function login(email: string, password: string) {
  return apiFetch<LoginResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export function fetchMe(signal?: AbortSignal) {
  return apiFetch<User>("/auth/me", { signal });
}
