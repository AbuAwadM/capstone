import { useState } from "react";
import ButtonGroup from "@/components/ui/ButtonGroup";
import OptionBadge from "@/components/ui/OptionBadge";
import SidePanel from "@/components/ui/SidePanel";
import type { Agent, AgentKind } from "@/types/agent";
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
  onSave: (agent: Agent) => void;
  onDelete: (agentId: number) => void;
  onDirtyChange: (dirty: boolean) => void;
}

// Same frame as the other detail panels: a fixed header, then a form whose fields scroll above a pinned footer.
function AgentSidePanel({ agent, agents, onSave, onDelete, onDirtyChange }: AgentSidePanelProps) {
  // Only used while adding: which kind of agent the form creates.
  const [newKind, setNewKind] = useState<AgentKind>("human");
  const formProps = { agents, onSave, onDelete, onDirtyChange };

  const header = agent ? (
    <div className="flex items-center gap-3">
      <AgentAvatar agent={agent} className="w-10 h-10" />
      <div className="min-w-0 mr-auto">
        <h2 className="text-lg font-semibold text-gray-900 truncate">{agent.name}</h2>
        <p className="text-xs text-gray-500">Added {formatDate(agent.createdAt)}</p>
      </div>
      <div className="flex flex-wrap justify-end gap-1.5">
        <OptionBadge options={KIND_OPTIONS} value={agent.kind} />
        <OptionBadge options={STATUS_OPTIONS} value={agent.status} />
      </div>
    </div>
  ) : (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold text-gray-900">New Agent</h2>
      <ButtonGroup
        size="small"
        label="Type of agent"
        buttons={KIND_OPTIONS.map((option) => ({
          label: option.label,
          active: newKind === option.value,
          onClick: () => setNewKind(option.value),
        }))}
      />
    </div>
  );

  // Narrowing on `kind` picks the matching form and gives it the right agent type.
  let form;
  if (agent) {
    form =
      agent.kind === "human" ? (
        <HumanAgentForm agent={agent} {...formProps} />
      ) : (
        <AIAgentForm agent={agent} {...formProps} />
      );
  } else {
    form =
      newKind === "human" ? (
        <HumanAgentForm agent={null} {...formProps} />
      ) : (
        <AIAgentForm agent={null} {...formProps} />
      );
  }

  return <SidePanel header={header}>{form}</SidePanel>;
}

export default AgentSidePanel;
