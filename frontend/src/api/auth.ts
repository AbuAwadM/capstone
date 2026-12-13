// Types mirror backend/modules/auth/schemas.py and modules/agents/schemas.py.
import type { AgentRole, HumanAgentStatus } from "@/types/agent";
import type { CurrentAgent } from "@/types/auth";
import type { AgentPermission } from "@/types/settings";
import { throwIfFailed } from "./products";

/** The logged-in human agent, as /api/auth/me returns it (MeOut). */
export interface MeOut {
  id: number;
  name: string;
  email: string;
  role: AgentRole;
  status: HumanAgentStatus;
  profile_picture_url: string | null;
  last_active_at: string | null; // ISO date-time
  created_at: string; // ISO date-time
  permissions: AgentPermission[];
}

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/auth";

function toCurrentAgent(me: MeOut): CurrentAgent {
  return {
    id: me.id,
    kind: "human",
    name: me.name,
    email: me.email,
    role: me.role,
    status: me.status,
    profilePictureUrl: me.profile_picture_url,
    lastActiveAt: me.last_active_at,
    createdAt: me.created_at,
    permissions: me.permissions,
  };
}

// These use fetch, not apiFetch: a 401 here is an answer ("wrong password",
// "not logged in"), not a sign that the login just expired.

async function postJson(url: string, body: unknown): Promise<CurrentAgent> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await throwIfFailed(response);
  return toCurrentAgent((await response.json()) as MeOut);
}

/** Throws "Invalid email or password" when the login is refused. Sets the login cookie. */
export function login(email: string, password: string): Promise<CurrentAgent> {
  return postJson(`${BASE_URL}/login`, { email, password });
}

/** Choose a password from an invite link; logs in on success. */
export function acceptInvite(token: string, password: string): Promise<CurrentAgent> {
  return postJson(`${BASE_URL}/accept-invite`, { token, password });
}

export async function logout(): Promise<void> {
  const response = await fetch(`${BASE_URL}/logout`, { method: "POST" });
  await throwIfFailed(response);
}

/** The logged-in human agent, or null when nobody is logged in. */
export async function fetchMe(signal?: AbortSignal): Promise<CurrentAgent | null> {
  const response = await fetch(`${BASE_URL}/me`, { signal });
  if (response.status === 401) return null;
  await throwIfFailed(response);
  return toCurrentAgent((await response.json()) as MeOut);
}
