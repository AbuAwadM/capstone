import type { HumanAgent } from "@/types/agent";
import type { AgentPermission } from "@/types/settings";

// The logged-in human agent. Admins have every permission; an agent has the ones
// switched on for the Agent role in Settings → Permissions.
export interface CurrentAgent extends HumanAgent {
  permissions: AgentPermission[];
}
