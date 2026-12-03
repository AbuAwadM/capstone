import { useState } from "react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import type { Agent, AgentRole, HumanAgent } from "@/types/agent";
import { formatDate, formatRelativeTime } from "@/utils/format";
import { ROLE_DESCRIPTIONS, ROLE_OPTIONS } from "../constants";
import { isHuman, isLastActiveAdmin } from "../utils";

interface HumanAgentFormValues {
  name: string;
  email: string;
  role: AgentRole;
}

function toFormValues(agent: HumanAgent | null): HumanAgentFormValues {
  if (!agent) return { name: "", email: "", role: "agent" };
  return { name: agent.name, email: agent.email, role: agent.role };
}

// Which confirm dialog is open, if any.
type PendingAction = "deactivate" | "cancelInvite" | null;

interface HumanAgentFormProps {
  // null = inviting a new human agent.
  agent: HumanAgent | null;
  agents: Agent[];
  onSave: (agent: HumanAgent) => void;
  onDelete: (agentId: number) => void;
}

function HumanAgentForm({ agent, agents, onSave, onDelete }: HumanAgentFormProps) {
  const initialForm = toFormValues(agent);
  const [form, setForm] = useState<HumanAgentFormValues>(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [inviteResent, setInviteResent] = useState(false);

  // The only active admin can't lose admin rights, or nobody could manage agents.
  const isLastAdmin = agent !== null && isLastActiveAdmin(agent, agents);

  function updateField<K extends keyof HumanAgentFormValues>(
    field: K,
    value: HumanAgentFormValues[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();

    // The email is their login, so two agents can't share one.
    const emailTaken = agents.some(
      (other) => isHuman(other) && other.id !== agent?.id && other.email.toLowerCase() === email,
    );
    if (emailTaken) {
      setError("Another agent already uses this email.");
      return;
    }
    if (isLastAdmin && form.role !== "admin") {
      setError("This is the only active admin. Make another agent an admin first.");
      return;
    }

    if (agent) {
      onSave({ ...agent, name, email, role: form.role });
    } else {
      // TODO: the backend sends the invite email; they become active on first login.
      onSave({
        id: 0, // set by the server
        kind: "human",
        name,
        email,
        role: form.role,
        status: "invited",
        profilePictureUrl: null,
        lastActiveAt: null,
        createdAt: new Date().toISOString(),
      });
    }
  }

  function handleResendInvite() {
    // TODO: call the FastAPI endpoint that resends the invite email.
    setInviteResent(true);
  }

  function handleConfirm() {
    if (!agent) return;
    if (pendingAction === "deactivate") onSave({ ...agent, status: "deactivated" });
    if (pendingAction === "cancelInvite") onDelete(agent.id);
    setPendingAction(null);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 gap-3 overflow-y-auto">
        <FormField label="Full name">
          {(id) => (
            <input
              id={id}
              type="text"
              required
              value={form.name}
              placeholder="e.g. Rana Saleh"
              onChange={(event) => updateField("name", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>

        <FormField
          label="Email"
          hint={agent ? "They log in with this email." : "We'll send the invite to this email."}
        >
          {(id, hintId) => (
            <input
              id={id}
              type="email"
              required
              aria-describedby={hintId}
              value={form.email}
              placeholder="name@example.com"
              onChange={(event) => updateField("email", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-gray-700">Role</span>
          <DropDown
            value={form.role}
            options={ROLE_OPTIONS}
            placeholder="Select a role"
            onChange={(role) => role && updateField("role", role as AgentRole)}
          />
          <p className="text-xs text-gray-500">{ROLE_DESCRIPTIONS[form.role]}</p>
        </div>

        {/* Access changes apply straight away; they aren't part of Save. */}
        {agent && (
          <section className="pt-3 mt-1 border-t border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-1">Access</h3>

            {agent.status === "active" && (
              <>
                <p className="text-sm text-gray-600">
                  Can log in.{" "}
                  {agent.lastActiveAt && `Last active: ${formatRelativeTime(agent.lastActiveAt)}.`}
                </p>
                {isLastAdmin ? (
                  <p className="mt-2 text-xs text-gray-500">
                    This is the only active admin, so they can't be deactivated. Make another agent
                    an admin first.
                  </p>
                ) : (
                  <Button
                    type="button"
                    color="clear"
                    className="mt-2 text-red-600"
                    onClick={() => setPendingAction("deactivate")}
                  >
                    Deactivate
                  </Button>
                )}
              </>
            )}

            {agent.status === "invited" && (
              <>
                <p className="text-sm text-gray-600">
                  Invited {formatDate(agent.createdAt)}. They haven't logged in yet.
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <Button type="button" color="clear" onClick={handleResendInvite}>
                    Resend invite
                  </Button>
                  {inviteResent && (
                    <span role="status" className="text-xs text-green-700">
                      Invite sent again.
                    </span>
                  )}
                </div>
              </>
            )}

            {agent.status === "deactivated" && (
              <>
                <p className="text-sm text-gray-600">
                  Can't log in. Their past replies and orders still show their name.
                </p>
                <Button
                  type="button"
                  color="clear"
                  className="mt-2"
                  onClick={() => onSave({ ...agent, status: "active" })}
                >
                  Reactivate
                </Button>
              </>
            )}
          </section>
        )}
      </div>

      {error && (
        <p role="alert" className="shrink-0 pt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {/* Cancel invite sits apart on the left so it's harder to hit by mistake. People who
          have logged in are deactivated rather than deleted, so their history keeps their name. */}
      <div className="flex items-center justify-between shrink-0 gap-2 pt-3 mt-3 border-t border-gray-200">
        {agent?.status === "invited" && (
          <Button type="button" color="danger" onClick={() => setPendingAction("cancelInvite")}>
            Cancel invite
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
          <Button type="submit">{agent ? "Save changes" : "Send invite"}</Button>
        </div>
      </div>

      <ConfirmDialog
        open={pendingAction !== null}
        title={pendingAction === "deactivate" ? `Deactivate ${agent?.name}?` : "Cancel invite?"}
        message={
          pendingAction === "deactivate"
            ? "They won't be able to log in. Their past replies and orders keep their name, and you can reactivate them later."
            : "The invite link will stop working and they'll be removed from the list."
        }
        confirmLabel={pendingAction === "deactivate" ? "Deactivate" : "Cancel invite"}
        cancelLabel="Keep"
        tone="danger"
        onConfirm={handleConfirm}
        onCancel={() => setPendingAction(null)}
      />
    </form>
  );
}

export default HumanAgentForm;
