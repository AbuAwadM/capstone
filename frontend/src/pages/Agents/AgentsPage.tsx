import { useState } from "react";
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
import type { Agent } from "@/types/agent";
import { formatRelativeTime } from "@/utils/format";
import AgentAvatar from "./Components/AgentAvatar";
import AgentSidePanel from "./Components/AgentSidePanel";
import { EMPTY_FILTERS, KIND_OPTIONS, ROLE_OPTIONS, STATUS_OPTIONS } from "./constants";
import { filterAgents, getChannelsWithoutAI, isAI, isHuman } from "./utils";

// Placeholder data — replace with the response from the FastAPI endpoint.
const INITIAL_AGENTS = dummyAgents as Agent[];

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
  const [agents, setAgents] = useState<Agent[]>(INITIAL_AGENTS);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // null: nothing selected. NEW_ROW_ID: the panel shows the "New Agent" form.
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const visibleAgents = filterAgents(agents, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedAgent = agents.find((agent) => String(agent.id) === selectedAgentId) ?? null;
  const channelsWithoutAI = getChannelsWithoutAI(agents);

  // TODO: POST / PATCH through the FastAPI endpoint; the server will set the id.
  function handleSave(agent: Agent) {
    const isNew = !agents.some((a) => a.id === agent.id);
    if (isNew) {
      const saved = { ...agent, id: Math.max(0, ...agents.map((a) => a.id)) + 1 };
      setAgents((current) => [...current, saved]);
      setSelectedAgentId(String(saved.id));
    } else {
      setAgents((current) => current.map((a) => (a.id === agent.id ? agent : a)));
    }
  }

  // TODO: DELETE through the FastAPI endpoint.
  function handleDelete(agentId: number) {
    setAgents((current) => current.filter((a) => a.id !== agentId));
    setSelectedAgentId(null);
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
            key={selectedAgent?.id ?? NEW_ROW_ID}
            agent={selectedAgent}
            agents={agents}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        ) : (
          <EmptySidePanel message="Select an agent to see their details and access, or add a new one." />
        )
      }
    >
      <Table
        columns={COLUMNS}
        rows={visibleAgents}
        getRowId={(agent) => String(agent.id)}
        emptyMessage={agents.length === 0 ? "No agents yet." : "No agents match your filters."}
        selectedRowId={selectedAgentId}
        onRowClick={(agent) => setSelectedAgentId(String(agent.id))}
      />
    </TabularPageLayout>
  );
}

export default AgentsPage;
