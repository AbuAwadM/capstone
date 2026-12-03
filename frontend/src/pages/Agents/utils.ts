import type { Platform } from "@/api/conversations";
import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import { PLATFORMS } from "@/constants/platforms";
import type { AIAgent, Agent, HumanAgent } from "@/types/agent";

export function isHuman(agent: Agent): agent is HumanAgent {
  return agent.kind === "human";
}

export function isAI(agent: Agent): agent is AIAgent {
  return agent.kind === "ai";
}

/** Active admins. The shop must always keep at least one, or nobody could manage agents. */
export function countActiveAdmins(agents: Agent[]): number {
  return agents.filter(
    (agent) => isHuman(agent) && agent.role === "admin" && agent.status === "active",
  ).length;
}

/** True when this agent is the only active admin, so it can't be demoted or deactivated. */
export function isLastActiveAdmin(agent: Agent, agents: Agent[]): boolean {
  return (
    isHuman(agent) &&
    agent.role === "admin" &&
    agent.status === "active" &&
    countActiveAdmins(agents) === 1
  );
}

/** Channels no active AI agent answers on; only human agents reply there. */
export function getChannelsWithoutAI(agents: Agent[]): Platform[] {
  const covered = new Set(
    agents.filter(isAI).filter((a) => a.status === "active").flatMap((a) => a.channels),
  );
  return (Object.keys(PLATFORMS) as Platform[]).filter((platform) => !covered.has(platform));
}

export function filterAgents(
  agents: Agent[],
  { query = "", kind = "", role = "", status = "" }: FilterValues,
): Agent[] {
  const search = query.trim().toLowerCase();

  return agents.filter(
    (agent) =>
      (!search ||
        agent.name.toLowerCase().includes(search) ||
        (isHuman(agent) && agent.email.toLowerCase().includes(search))) &&
      (!kind || agent.kind === kind) &&
      // AI agents have no role, so a role filter only keeps human agents.
      (!role || (isHuman(agent) && agent.role === role)) &&
      (!status || agent.status === status),
  );
}
