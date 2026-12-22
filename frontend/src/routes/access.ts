import type { CurrentAgent } from "@/types/auth";
import type { AgentPermission } from "@/types/settings";
import { PATHS } from "./paths";

// Who can open each page. The route guard and the sidebar both read this, so a
// link is never shown for a page that would bounce the user away.
// The backend checks the same rules on every request (tests/modules/test_access.py);
// this only decides what to show.
type PageAccess = { permission: AgentPermission } | { adminOnly: true };

const PAGE_ACCESS: Record<string, PageAccess> = {
  [PATHS.dashboard]: { permission: "viewDashboard" },
  [PATHS.products]: { permission: "viewProducts" },
  [PATHS.orders]: { permission: "viewOrders" },
  [PATHS.customers]: { permission: "viewCustomers" },
  [PATHS.agents]: { adminOnly: true },
  [PATHS.settings]: { adminOnly: true },
  // The Agent Console isn't listed: every human agent can reply to customers.
};

export function canOpen(agent: CurrentAgent, path: string): boolean {
  const access = PAGE_ACCESS[path];
  if (!access) return true;
  if ("adminOnly" in access) return agent.role === "admin";
  return agent.permissions.includes(access.permission);
}

/** The AI Assistant pin in the Agent Console. The backend allows /api/ai/ask to admins only. */
export function canUseAiAssistant(agent: CurrentAgent | null | undefined): boolean {
  return agent?.role === "admin";
}

/** Where to land after logging in: the dashboard if they can see it, else the Agent Console. */
export function homePath(agent: CurrentAgent): string {
  return canOpen(agent, PATHS.dashboard) ? PATHS.dashboard : PATHS.agentConsole;
}
