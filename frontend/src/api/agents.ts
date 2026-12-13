// Human agents. Types mirror backend/modules/agents/schemas.py.
// AI agents have no backend yet; the Agents page still uses sample data for them.
import { throwIfFailed } from "@/api/products";
import type { AgentRole, HumanAgent, HumanAgentStatus } from "@/types/agent";
import { INVITE_TOKEN_PARAM, PATHS } from "@/routes/paths";
import { apiFetch } from "./client";

/** One human agent as /api/human-agents returns it (HumanAgentOut). */
export interface HumanAgentOut {
  id: number;
  name: string;
  email: string;
  role: AgentRole;
  status: HumanAgentStatus;
  profile_picture_url: string | null;
  last_active_at: string | null; // ISO date-time
  created_at: string; // ISO date-time
}

/** Returned once when an invite is created or renewed (InviteLinkOut). */
interface InviteLinkOut {
  agent: HumanAgentOut;
  invite_token: string;
  invite_expires_at: string; // ISO date-time
}

/** The link the admin copies and sends; the backend only ever shows it once. */
export interface InviteLink {
  url: string;
  expiresAt: string; // ISO date-time
}

/** Body of PATCH /api/human-agents/{id} (HumanAgentUpdate): only the fields that changed. */
export type HumanAgentUpdate = Partial<{
  name: string;
  email: string;
  role: AgentRole;
  status: "active" | "deactivated";
}>;

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/human-agents";

export function toHumanAgent(agent: HumanAgentOut): HumanAgent {
  return {
    id: agent.id,
    kind: "human",
    name: agent.name,
    email: agent.email,
    role: agent.role,
    status: agent.status,
    profilePictureUrl: agent.profile_picture_url,
    lastActiveAt: agent.last_active_at,
    createdAt: agent.created_at,
  };
}

function toInvite(body: InviteLinkOut): { agent: HumanAgent; invite: InviteLink } {
  const params = new URLSearchParams({ [INVITE_TOKEN_PARAM]: body.invite_token });
  return {
    agent: toHumanAgent(body.agent),
    invite: {
      url: `${window.location.origin}${PATHS.acceptInvite}?${params}`,
      expiresAt: body.invite_expires_at,
    },
  };
}

async function send(url: string, method: string, body?: unknown): Promise<Response> {
  const response = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await throwIfFailed(response);
  return response;
}

export async function fetchHumanAgents(signal?: AbortSignal): Promise<HumanAgent[]> {
  const response = await apiFetch(BASE_URL, { signal });
  await throwIfFailed(response);
  return ((await response.json()) as HumanAgentOut[]).map(toHumanAgent);
}

/** Invite someone. Returns the new (invited) agent and the link to send them. */
export async function inviteHumanAgent(fields: {
  name: string;
  email: string;
  role: AgentRole;
}): Promise<{ agent: HumanAgent; invite: InviteLink }> {
  const response = await send(BASE_URL, "POST", fields);
  return toInvite((await response.json()) as InviteLinkOut);
}

/** A new link for someone who hasn't accepted yet; the old one stops working. */
export async function renewInvite(id: number): Promise<{ agent: HumanAgent; invite: InviteLink }> {
  const response = await send(`${BASE_URL}/${id}/invite-link`, "POST");
  return toInvite((await response.json()) as InviteLinkOut);
}

export async function updateHumanAgent(id: number, changes: HumanAgentUpdate): Promise<HumanAgent> {
  const response = await send(`${BASE_URL}/${id}`, "PATCH", changes);
  return toHumanAgent((await response.json()) as HumanAgentOut);
}

/** Only for an invite that hasn't been accepted; the backend answers 204. */
export async function cancelInvite(id: number): Promise<void> {
  await send(`${BASE_URL}/${id}`, "DELETE");
}
