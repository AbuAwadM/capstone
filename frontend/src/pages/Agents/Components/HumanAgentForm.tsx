import { useRef, useState } from "react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import FormFooter from "@/components/ui/FormFooter";
import type { Agent, AgentRole, HumanAgent } from "@/types/agent";
import { formatDate, formatRelativeTime } from "@/utils/format";
import { ROLE_DESCRIPTIONS, ROLE_OPTIONS } from "../constants";
import { useAgentForm } from "../useAgentForm";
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

// Loose on purpose: the invite email is the real check that the address works.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Which confirm dialog is open, if any.
type PendingAction = "deactivate" | "cancelInvite" | null;

interface HumanAgentFormProps {
  // null = inviting a new human agent.
  agent: HumanAgent | null;
  agents: Agent[];
  onSave: (agent: HumanAgent) => void;
  onDelete: (agentId: number) => void;
  onDirtyChange: (dirty: boolean) => void;
}

function HumanAgentForm({ agent, agents, onSave, onDelete, onDirtyChange }: HumanAgentFormProps) {
  const { form, setForm, isDirty, error, setError, updateField, reset } = useAgentForm(
    toFormValues(agent),
    onDirtyChange,
  );
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [inviteResent, setInviteResent] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  // The only active admin can't lose admin rights, or nobody could manage agents.
  const isLastAdmin = agent !== null && isLastActiveAdmin(agent, agents);

  function fail(field: "name" | "email", message: string) {
    setError({ field, message });
    (field === "name" ? nameRef : emailRef).current?.focus();
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();

    if (!name) return fail("name", "Enter their full name.");
    if (!email) return fail("email", "Enter their email.");
    if (!EMAIL_PATTERN.test(email)) return fail("email", "Enter a valid email, like name@example.com.");
    // The email is their login, so two agents can't share one.
    const emailTaken = agents.some(
      (other) => isHuman(other) && other.id !== agent?.id && other.email.toLowerCase() === email,
    );
    if (emailTaken) return fail("email", "Another agent already uses this email.");

    const values = { name, email, role: form.role };
    if (agent) {
      onSave({ ...agent, ...values });
      // Show the cleaned-up values, so the form counts as saved.
      setForm(values);
    } else {
      // TODO: the backend sends the invite email; they become active on first login.
      onSave({
        id: 0, // set by the server
        kind: "human",
        ...values,
        status: "invited",
        profilePictureUrl: null,
        lastActiveAt: null,
        createdAt: new Date().toISOString(),
      });
    }
  }

  function handleResendInvite() {
    // TODO: POST to the FastAPI resend-invite endpoint. Show "Invite sent again." only once it
    // succeeds, and an error if it fails. Until then nothing is actually sent.
    setInviteResent(true);
  }

  function handleConfirm() {
    if (!agent) return;
    if (pendingAction === "deactivate") onSave({ ...agent, status: "deactivated" });
    if (pendingAction === "cancelInvite") onDelete(agent.id);
    setPendingAction(null);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 gap-3 p-4 overflow-y-auto">
        <FormField label="Full name">
          {(id) => (
            <input
              ref={nameRef}
              id={id}
              type="text"
              autoComplete="off"
              aria-invalid={error?.field === "name" || undefined}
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
              ref={emailRef}
              id={id}
              type="email"
              autoComplete="off"
              aria-describedby={hintId}
              aria-invalid={error?.field === "email" || undefined}
              value={form.email}
              placeholder="name@example.com"
              onChange={(event) => updateField("email", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>

        <FormField
          label="Role"
          hint={
            isLastAdmin
              ? "They're the only active admin, so their role can't change."
              : ROLE_DESCRIPTIONS[form.role]
          }
        >
          {(id, hintId) => (
            <DropDown
              id={id}
              aria-describedby={hintId}
              value={form.role}
              options={ROLE_OPTIONS}
              placeholder="Select a role"
              disabled={isLastAdmin}
              onChange={(role) => role && updateField("role", role)}
            />
          )}
        </FormField>

        {/* Access changes apply straight away; they aren't part of Save. */}
        {agent && (
          <section className="pt-3 mt-1 border-t border-gray-200">
            <h3 className="mb-1 text-sm font-semibold text-gray-700">Access</h3>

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
                  <Button color="clear" onClick={handleResendInvite}>
                    Resend invite
                  </Button>
                  <span role="status" className="text-xs text-green-700">
                    {inviteResent ? "Invite sent again." : ""}
                  </span>
                </div>
              </>
            )}

            {agent.status === "deactivated" && (
              <>
                <p className="text-sm text-gray-600">
                  Can't log in. Their past replies and orders still show their name.
                </p>
                <Button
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

      {/* People who have logged in are deactivated rather than deleted, so their history keeps
          their name; only an invite nobody accepted can be removed. */}
      <FormFooter
        submitLabel={agent ? "Save changes" : "Send invite"}
        onReset={reset}
        disabled={!isDirty}
        error={error?.message}
        danger={
          agent?.status === "invited" && (
            <Button color="danger" onClick={() => setPendingAction("cancelInvite")}>
              Cancel invite
            </Button>
          )
        }
      />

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
