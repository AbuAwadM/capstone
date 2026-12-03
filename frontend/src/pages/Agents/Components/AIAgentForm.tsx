import { useId, useRef, useState } from "react";
import type { AIMode, Platform } from "@/types/conversation";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import FormField, { inputClassName } from "@/components/ui/FormField";
import FormFooter from "@/components/ui/FormFooter";
import PlatformBadge from "@/components/ui/PlatformBadge";
import Toggle from "@/components/ui/Toggle";
import { AI_MODE_OPTIONS } from "@/constants/conversations";
import { ALL_PLATFORMS } from "@/constants/platforms";
import type { AIAgent, Agent } from "@/types/agent";
import { useAgentForm } from "../useAgentForm";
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

interface AIAgentFormProps {
  // null = adding a new AI agent.
  agent: AIAgent | null;
  agents: Agent[];
  onSave: (agent: AIAgent) => void;
  onDelete: (agentId: number) => void;
  onDirtyChange: (dirty: boolean) => void;
}

function AIAgentForm({ agent, agents, onSave, onDelete, onDirtyChange }: AIAgentFormProps) {
  const { form, setForm, isDirty, error, setError, updateField, reset } = useAgentForm(
    toFormValues(agent),
    onDirtyChange,
  );
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const modeName = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const channelsRef = useRef<HTMLFieldSetElement>(null);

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

  function toggleChannel(platform: Platform, checked: boolean) {
    updateField(
      "channels",
      // Kept in the same order as PLATFORMS, so badges always line up the same way.
      ALL_PLATFORMS.filter((p) => (p === platform ? checked : form.channels.includes(p))),
    );
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { ...form, name: form.name.trim(), instructions: form.instructions.trim() };

    if (!values.name) {
      setError({ field: "name", message: "Enter a name for this AI agent." });
      nameRef.current?.focus();
      return;
    }
    if (values.channels.length === 0) {
      setError({ field: "channels", message: "Pick at least one channel for this AI agent to answer on." });
      channelsRef.current?.querySelector("input")?.focus();
      return;
    }

    if (agent) {
      onSave({ ...agent, ...values });
      // Show the cleaned-up values, so the form counts as saved.
      setForm(values);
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
    <form noValidate onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 gap-3 p-4 overflow-y-auto">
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
              ref={nameRef}
              id={id}
              type="text"
              autoComplete="off"
              aria-invalid={error?.field === "name" || undefined}
              value={form.name}
              placeholder="e.g. Sales Assistant"
              onChange={(event) => updateField("name", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>

        <fieldset ref={channelsRef} className="flex flex-col gap-1.5">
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
                  aria-invalid={error?.field === "channels" || undefined}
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
                onChange={() => updateField("aiMode", option.value)}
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

      <FormFooter
        submitLabel={agent ? "Save changes" : "Add AI agent"}
        onReset={reset}
        disabled={!isDirty}
        error={error?.message}
        danger={
          agent && (
            <Button color="danger" onClick={() => setIsDeleteDialogOpen(true)}>
              Delete
            </Button>
          )
        }
      />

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
