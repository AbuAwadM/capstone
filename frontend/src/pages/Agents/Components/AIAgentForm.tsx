import { useId, useState } from "react";
import type { AIMode, Platform } from "@/api/conversations";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import FormField, { inputClassName } from "@/components/ui/FormField";
import PlatformBadge from "@/components/ui/PlatformBadge";
import Toggle from "@/components/ui/Toggle";
import { AI_MODE_OPTIONS } from "@/constants/conversations";
import { PLATFORMS } from "@/constants/platforms";
import type { AIAgent, Agent } from "@/types/agent";
import { isAI } from "../utils";

interface AIAgentFormValues {
  name: string;
  aiMode: AIMode;
  channels: Platform[];
  instructions: string;
}

function toFormValues(agent: AIAgent | null): AIAgentFormValues {
  if (!agent) return { name: "", aiMode: "review_first", channels: [], instructions: "" };
  return {
    name: agent.name,
    aiMode: agent.aiMode,
    channels: agent.channels,
    instructions: agent.instructions,
  };
}

const ALL_PLATFORMS = Object.keys(PLATFORMS) as Platform[];

interface AIAgentFormProps {
  // null = adding a new AI agent.
  agent: AIAgent | null;
  agents: Agent[];
  onSave: (agent: AIAgent) => void;
  onDelete: (agentId: number) => void;
}

function AIAgentForm({ agent, agents, onSave, onDelete }: AIAgentFormProps) {
  const initialForm = toFormValues(agent);
  const [form, setForm] = useState<AIAgentFormValues>(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const modeName = useId();

  // Other active AI agents per channel, so the admin can see when two would answer the same chats.
  const otherAgentsByChannel = new Map<Platform, string[]>();
  for (const other of agents.filter(isAI)) {
    if (other.id === agent?.id || other.status !== "active") continue;
    for (const platform of other.channels) {
      otherAgentsByChannel.set(platform, [
        ...(otherAgentsByChannel.get(platform) ?? []),
        other.name,
      ]);
    }
  }

  function updateField<K extends keyof AIAgentFormValues>(field: K, value: AIAgentFormValues[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  function toggleChannel(platform: Platform, checked: boolean) {
    updateField(
      "channels",
      // Kept in the same order as PLATFORMS, so badges always line up the same way.
      ALL_PLATFORMS.filter((p) => (p === platform ? checked : form.channels.includes(p))),
    );
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.channels.length === 0) {
      setError("Pick at least one channel for this AI agent to answer on.");
      return;
    }

    const values = { ...form, name: form.name.trim(), instructions: form.instructions.trim() };
    if (agent) {
      onSave({ ...agent, ...values });
    } else {
      onSave({
        id: 0, // set by the server
        kind: "ai",
        status: "active",
        createdAt: new Date().toISOString(),
        ...values,
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 gap-3 overflow-y-auto">
        {/* Pausing applies straight away, like the Human Mode button in the Agent Console. */}
        {agent && (
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-gray-50">
            <div>
              <p className="text-sm font-medium text-gray-700">Replying to customers</p>
              <p className="text-xs text-gray-500">
                {agent.status === "active"
                  ? "On. It answers on the channels below."
                  : "Paused. Human agents handle its channels."}
              </p>
            </div>
            <Toggle
              checked={agent.status === "active"}
              label={`${agent.name} replying to customers`}
              onChange={(on) => onSave({ ...agent, status: on ? "active" : "paused" })}
            />
          </div>
        )}

        <FormField label="Name">
          {(id) => (
            <input
              id={id}
              type="text"
              required
              value={form.name}
              placeholder="e.g. Sales Assistant"
              onChange={(event) => updateField("name", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium text-gray-700">Channels</legend>
          {ALL_PLATFORMS.map((platform) => {
            const others = otherAgentsByChannel.get(platform);
            return (
              <label
                key={platform}
                className="flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg cursor-pointer hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={form.channels.includes(platform)}
                  onChange={(event) => toggleChannel(platform, event.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
                <PlatformBadge platform={platform} />
                {others && (
                  <span className="ml-auto text-xs text-gray-500 truncate">
                    Used by {others.join(", ")}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium text-gray-700">Reply mode</legend>
          {AI_MODE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`flex items-start gap-2 p-2 border rounded-lg cursor-pointer ${
                form.aiMode === option.value
                  ? "border-blue-600 bg-blue-50"
                  : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              <input
                type="radio"
                name={modeName}
                value={option.value}
                checked={form.aiMode === option.value}
                onChange={() => updateField("aiMode", option.value as AIMode)}
                className="mt-0.5 w-4 h-4 accent-blue-600"
              />
              <span>
                <span className="block text-sm font-medium text-gray-900">{option.label}</span>
                <span className="block text-xs text-gray-500">{option.description}</span>
              </span>
            </label>
          ))}
          <p className="text-xs text-gray-500">
            New conversations start in this mode. Agents can still switch one conversation in the
            Agent Console.
          </p>
        </fieldset>

        <FormField
          label="Instructions"
          hint="Tone, shop policies and when to hand the chat to a human agent. Product details come from each product's Description for AI."
        >
          {(id, hintId) => (
            <textarea
              id={id}
              rows={5}
              aria-describedby={hintId}
              value={form.instructions}
              onChange={(event) => updateField("instructions", event.target.value)}
              className={`${inputClassName} resize-none`}
            />
          )}
        </FormField>
      </div>

      {error && (
        <p role="alert" className="shrink-0 pt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {/* Delete sits apart on the left so it's harder to hit by mistake. */}
      <div className="flex items-center justify-between shrink-0 gap-2 pt-3 mt-3 border-t border-gray-200">
        {agent && (
          <Button type="button" color="danger" onClick={() => setIsDeleteDialogOpen(true)}>
            Delete
          </Button>
        )}
        <div className="flex gap-2 ml-auto">
          <Button
            type="button"
            color="clear"
            onClick={() => {
              setForm(initialForm);
              setError(null);
            }}
          >
            Reset
          </Button>
          <Button type="submit">{agent ? "Save changes" : "Add AI agent"}</Button>
        </div>
      </div>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        title={`Delete ${agent?.name}?`}
        message="It will stop replying, and human agents will handle its channels. To stop it for a while instead, turn off Replying to customers. This can't be undone."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => {
          setIsDeleteDialogOpen(false);
          if (agent) onDelete(agent.id);
        }}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </form>
  );
}

export default AIAgentForm;
