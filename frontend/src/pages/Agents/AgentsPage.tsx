import { useEffect, useState } from "react";
import {
  cancelInvite,
  fetchHumanAgents,
  inviteHumanAgent,
  renewInvite,
  updateHumanAgent,
  type HumanAgentUpdate,
  type InviteLink,
} from "@/api/agents";
import TabularPageLayout, {
  EmptySidePanel,
  NEW_ROW_ID,
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import OptionBadge from "@/components/ui/OptionBadge";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { PLATFORMS } from "@/constants/platforms";
import dummyAgents from "@/data/dummyAgents.json";
import { useAuth } from "@/hooks/useAuth";
import type { AIAgent, Agent, HumanAgent } from "@/types/agent";
import { formatRelativeTime } from "@/utils/format";
import AgentAvatar from "./Components/AgentAvatar";
import AgentSidePanel from "./Components/AgentSidePanel";
import { EMPTY_FILTERS, KIND_OPTIONS, ROLE_OPTIONS, STATUS_OPTIONS } from "./constants";
import { filterAgents, getChannelsWithoutAI, isAI, isHuman } from "./utils";

// AI agents have no backend yet, so they're sample data kept in the page until they do.
// Human agents come from /api/human-agents.
const SAMPLE_AI_AGENTS = (dummyAgents as Agent[]).filter(isAI);

// Human and AI agents are numbered separately, so a row's id includes its kind.
function rowKey(agent: Agent): string {
  return `${agent.kind}-${agent.id}`;
}

const COLUMNS: Column<Agent>[] = [
  {
    key: "agent",
    header: "Agent",
    render: (agent) => (
      <div className="flex items-center gap-3">
        <AgentAvatar agent={agent} />
        <div className="flex flex-col min-w-0">
          <span className="font-medium text-gray-900 whitespace-nowrap">{agent.name}</span>
          {isHuman(agent) && <span className="text-xs text-gray-500">{agent.email}</span>}
        </div>
      </div>
    ),
  },
  {
    key: "kind",
    header: "Type",
    render: (agent) => <OptionBadge options={KIND_OPTIONS} value={agent.kind} />,
  },
  {
    key: "role",
    header: "Role",
    render: (agent) =>
      isHuman(agent) ? (
        <OptionBadge options={ROLE_OPTIONS} value={agent.role} />
      ) : (
        <span className="text-gray-400">—</span>
      ),
  },
  {
    key: "channels",
    header: "Channels",
    // Human agents see every channel, so only AI agents list theirs.
    render: (agent) =>
      isAI(agent) ? (
        agent.channels.length > 0 ? (
          <span className="flex flex-wrap gap-1.5">
            {agent.channels.map((platform) => (
              <PlatformBadge key={platform} platform={platform} />
            ))}
          </span>
        ) : (
          <span className="text-gray-400">None</span>
        )
      ) : (
        <span className="text-gray-500 whitespace-nowrap">All channels</span>
      ),
  },
  {
    key: "status",
    header: "Status",
    render: (agent) => <OptionBadge options={STATUS_OPTIONS} value={agent.status} />,
  },
  {
    key: "lastActive",
    header: "Last active",
    render: (agent) =>
      isHuman(agent) && agent.lastActiveAt ? (
        formatRelativeTime(agent.lastActiveAt)
      ) : (
        <span className="text-gray-400">—</span>
      ),
    className: "whitespace-nowrap",
  },
];

function AgentsPage() {
  const { agent: currentAgent, refresh } = useAuth();
  const [humanAgents, setHumanAgents] = useState<HumanAgent[]>([]);
  const [aiAgents, setAIAgents] = useState<AIAgent[]>(SAMPLE_AI_AGENTS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Invite links by human agent id. The backend shows each link only once, right after
  // it's made, so they're kept here until the page is left.
  const [inviteLinks, setInviteLinks] = useState<Record<number, InviteLink>>({});
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // null: nothing selected. NEW_ROW_ID: the panel shows the "New Agent" form.
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  // GET /api/human-agents once on load.
  useEffect(() => {
    const controller = new AbortController();
    fetchHumanAgents(controller.signal)
      .then((data) => {
        setHumanAgents(data);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Could not load agents");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const agents: Agent[] = [...humanAgents, ...aiAgents];
  const visibleAgents = filterAgents(agents, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedAgent = agents.find((agent) => rowKey(agent) === selectedAgentId) ?? null;
  const channelsWithoutAI = getChannelsWithoutAI(agents);

  function replaceHuman(updated: HumanAgent) {
    setHumanAgents((current) => current.map((a) => (a.id === updated.id ? updated : a)));
  }

  // Errors are thrown on to the form, which shows the backend's message.
  async function saveHuman(agent: HumanAgent) {
    const existing = humanAgents.find((a) => a.id === agent.id);
    if (!existing) {
      const { agent: created, invite } = await inviteHumanAgent({
        name: agent.name,
        email: agent.email,
        role: agent.role,
      });
      setHumanAgents((current) => [...current, created]);
      setInviteLinks((current) => ({ ...current, [created.id]: invite }));
      setSelectedAgentId(rowKey(created));
      return;
    }

    // Only what changed. The status only moves between active and deactivated here.
    const changes: HumanAgentUpdate = {};
    if (agent.name !== existing.name) changes.name = agent.name;
    if (agent.email !== existing.email) changes.email = agent.email;
    if (agent.role !== existing.role) changes.role = agent.role;
    if (agent.status !== existing.status && agent.status !== "invited") {
      changes.status = agent.status;
    }
    if (Object.keys(changes).length === 0) return;

    replaceHuman(await updateHumanAgent(agent.id, changes));
    // Editing yourself (e.g. stepping down from admin) changes what you can open.
    if (agent.id === currentAgent?.id) await refresh();
  }

  function saveAI(agent: AIAgent) {
    if (aiAgents.some((a) => a.id === agent.id)) {
      setAIAgents((current) => current.map((a) => (a.id === agent.id ? agent : a)));
      return;
    }
    const saved = { ...agent, id: Math.max(0, ...aiAgents.map((a) => a.id)) + 1 };
    setAIAgents((current) => [...current, saved]);
    setSelectedAgentId(rowKey(saved));
  }

  async function handleSave(agent: Agent) {
    if (isHuman(agent)) await saveHuman(agent);
    else saveAI(agent);
  }

  async function handleDelete(agent: Agent) {
    if (isHuman(agent)) {
      // Only pending invites can be deleted; the form only offers it for them.
      await cancelInvite(agent.id);
      setHumanAgents((current) => current.filter((a) => a.id !== agent.id));
    } else {
      setAIAgents((current) => current.filter((a) => a.id !== agent.id));
    }
    setSelectedAgentId(null);
  }

  async function handleRenewInvite(agent: HumanAgent) {
    const { agent: updated, invite } = await renewInvite(agent.id);
    replaceHuman(updated);
    setInviteLinks((current) => ({ ...current, [updated.id]: invite }));
  }

  // Numbers the admin acts on: who still has to accept, and channels with no AI cover.
  const stats = [
    { label: "Human agents", value: agents.filter(isHuman).length },
    { label: "AI agents", value: agents.filter(isAI).length },
    {
      label: "Pending invites",
      value: agents.filter((a) => isHuman(a) && a.status === "invited").length,
    },
    {
      label: "Channels without AI",
      value:
        channelsWithoutAI.length === 0
          ? "None"
          : channelsWithoutAI.map((platform) => PLATFORMS[platform].label).join(", "),
    },
  ];

  return (
    <TabularPageLayout
      topic="Agents"
      onAdd={() => setSelectedAgentId(NEW_ROW_ID)}
      stats={stats}
      filters={[
        { key: "kind", placeholder: "Filter by type", options: KIND_OPTIONS },
        { key: "role", placeholder: "Filter by role", options: ROLE_OPTIONS },
        { key: "status", placeholder: "Filter by status", options: STATUS_OPTIONS },
      ]}
      filterValues={filters}
      onFiltersChange={setFilters}
      // Remount per agent so the form starts from that agent's values.
      aside={
        selectedAgent || selectedAgentId === NEW_ROW_ID ? (
          <AgentSidePanel
            key={selectedAgent ? rowKey(selectedAgent) : NEW_ROW_ID}
            agent={selectedAgent}
            agents={agents}
            onSave={handleSave}
            onDelete={handleDelete}
            inviteLink={
              selectedAgent && isHuman(selectedAgent) ? inviteLinks[selectedAgent.id] : undefined
            }
            onRenewInvite={handleRenewInvite}
          />
        ) : (
          <EmptySidePanel message="Select an agent to see their details and access, or add a new one." />
        )
      }
    >
      <Table
        columns={COLUMNS}
        rows={visibleAgents}
        getRowId={rowKey}
        emptyMessage={
          isLoading
            ? "Loading agents…"
            : loadError
              ? `Could not load agents: ${loadError}`
              : agents.length === 0
                ? "No agents yet."
                : "No agents match your filters."
        }
        selectedRowId={selectedAgentId}
        onRowClick={(agent) => setSelectedAgentId(rowKey(agent))}
      />
    </TabularPageLayout>
  );
}

export default AgentsPage;
