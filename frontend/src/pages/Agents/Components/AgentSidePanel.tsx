import { useState } from "react";
import ButtonGroup from "@/components/ui/ButtonGroup";
import OptionBadge from "@/components/ui/OptionBadge";
import type { InviteLink } from "@/api/agents";
import type { AIAgent, Agent, AgentKind, HumanAgent } from "@/types/agent";
import { formatDate } from "@/utils/format";
import { KIND_OPTIONS, STATUS_OPTIONS } from "../constants";
import AgentAvatar from "./AgentAvatar";
import AIAgentForm from "./AIAgentForm";
import HumanAgentForm from "./HumanAgentForm";

interface AgentSidePanelProps {
  // null = adding a new agent.
  agent: Agent | null;
  // Every agent, for checks that span the team (last admin, duplicate email, shared channels).
  agents: Agent[];
  // Human agents are saved through the backend: a rejected promise shows its error in the form.
  onSave: (agent: Agent) => Promise<void>;
  onDelete: (agent: Agent) => Promise<void>;
  inviteLink?: InviteLink;
  onRenewInvite: (agent: HumanAgent) => Promise<void>;
}

// Same frame as the product panel: a fixed header, then a form whose fields scroll above a pinned footer.
function AgentSidePanel({
  agent,
  agents,
  onSave,
  onDelete,
  inviteLink,
  onRenewInvite,
}: AgentSidePanelProps) {
  // Only used while adding: which kind of agent the form creates.
  const [newKind, setNewKind] = useState<AgentKind>("human");
  const kind = agent?.kind ?? newKind;

  return (
    <div className="flex flex-col h-full bg-white rounded-lg shadow p-4">
      <header className="shrink-0 pb-3 mb-4 border-b border-gray-200">
        {agent ? (
          <div className="flex items-center gap-3">
            <AgentAvatar agent={agent} className="w-10 h-10" />
            <div className="min-w-0 mr-auto">
              <h2 className="truncate text-lg font-semibold">{agent.name}</h2>
              <p className="text-xs text-gray-500">Added {formatDate(agent.createdAt)}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-1.5">
              <OptionBadge options={KIND_OPTIONS} value={agent.kind} />
              <OptionBadge options={STATUS_OPTIONS} value={agent.status} />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">New Agent</h2>
            <ButtonGroup
              size="small"
              buttons={KIND_OPTIONS.map((option) => ({
                label: option.label,
                active: newKind === option.value,
                onClick: () => setNewKind(option.value as AgentKind),
              }))}
            />
          </div>
        )}
      </header>

      {kind === "human" ? (
        <HumanAgentForm
          agent={agent as HumanAgent | null}
          agents={agents}
          onSave={onSave}
          onDelete={onDelete}
          inviteLink={inviteLink}
          onRenewInvite={onRenewInvite}
        />
      ) : (
        <AIAgentForm
          agent={agent as AIAgent | null}
          agents={agents}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}

export default AgentSidePanel;
