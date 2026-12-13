import { useState } from "react";
import type { InviteLink } from "@/api/agents";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import CopyField from "@/components/ui/CopyField";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import { useAuth } from "@/hooks/useAuth";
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
  // The page sends these to the backend; a rejected promise's message is shown here.
  onSave: (agent: HumanAgent) => Promise<void>;
  onDelete: (agent: HumanAgent) => Promise<void>;
  // Only known right after inviting or renewing: the backend shows each link once.
  inviteLink?: InviteLink;
  onRenewInvite: (agent: HumanAgent) => Promise<void>;
}

function HumanAgentForm({
  agent,
  agents,
  onSave,
  onDelete,
  inviteLink,
  onRenewInvite,
}: HumanAgentFormProps) {
  const initialForm = toFormValues(agent);
  const [form, setForm] = useState<HumanAgentFormValues>(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [busy, setBusy] = useState(false);

  // The only active admin can't lose admin rights, or nobody could manage agents.
  const isLastAdmin = agent !== null && isLastActiveAdmin(agent, agents);
  // Deactivating yourself would lock you out mid-session; the backend refuses it too.
  const currentAgentId = useAuth().agent?.id;
  const isSelf = agent !== null && agent.id === currentAgentId;

  /** Runs a request, showing its error in the form and blocking double clicks meanwhile. */
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function updateField<K extends keyof HumanAgentFormValues>(
    field: K,
    value: HumanAgentFormValues[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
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
      await run(() => onSave({ ...agent, name, email, role: form.role }));
    } else {
      // The backend creates them as invited and returns their invite link.
      await run(() =>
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
        }),
      );
    }
  }

  async function handleConfirm() {
    const action = pendingAction;
    setPendingAction(null);
    if (!agent) return;
    if (action === "deactivate") await run(() => onSave({ ...agent, status: "deactivated" }));
    if (action === "cancelInvite") await run(() => onDelete(agent));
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
          hint={
            agent
              ? "They log in with this email."
              : "Their login. You'll get an invite link to send them."
          }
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
                {isSelf ? (
                  <p className="mt-2 text-xs text-gray-500">
                    You can't deactivate yourself. Another admin can.
                  </p>
                ) : isLastAdmin ? (
                  <p className="mt-2 text-xs text-gray-500">
                    This is the only active admin, so they can't be deactivated. Make another agent
                    an admin first.
                  </p>
                ) : (
                  <Button
                    type="button"
                    color="clear"
                    className="mt-2 text-red-600"
                    disabled={busy}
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
                  Invited {formatDate(agent.createdAt)}. They haven't accepted yet.
                </p>
                {inviteLink ? (
                  <div className="flex flex-col gap-1 mt-3">
                    <CopyField label="Invite link" value={inviteLink.url} />
                    <p className="text-xs text-gray-500">
                      Send them this link; they choose a password and can log in. It works until{" "}
                      {formatDate(inviteLink.expiresAt)}, and is shown only now.
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-gray-500">
                    Invite links are shown only once. Make a new one to send it again; the old link
                    stops working.
                  </p>
                )}
                <Button
                  type="button"
                  color="clear"
                  className="mt-2"
                  disabled={busy}
                  onClick={() => run(() => onRenewInvite(agent))}
                >
                  New invite link
                </Button>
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
                  disabled={busy}
                  onClick={() => run(() => onSave({ ...agent, status: "active" }))}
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
          <Button
            type="button"
            color="danger"
            disabled={busy}
            onClick={() => setPendingAction("cancelInvite")}
          >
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
          <Button type="submit" disabled={busy}>
            {agent ? "Save changes" : "Create invite"}
          </Button>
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
