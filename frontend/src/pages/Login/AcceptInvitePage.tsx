import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import Button from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import { homePath } from "../../routes/access";
import { INVITE_TOKEN_PARAM, PATHS } from "../../routes/paths";
import AuthCard from "./AuthCard";
import { authInputClassName, errorMessage } from "./utils";

// Same rule as the backend (NewPassword in modules/auth/schemas.py).
const MIN_PASSWORD_LENGTH = 8;

// Opened from the invite link an admin sent: /accept-invite?token=...
// The new agent chooses a password and is logged in.
function AcceptInvitePage() {
  const { acceptInvite } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get(INVITE_TOKEN_PARAM);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <AuthCard subtitle="This invite link is incomplete">
        <p className="text-sm text-center text-gray-600">
          Open the full link from your invite, or ask an admin for a new one.{" "}
          <Link to={PATHS.login} className="text-blue-600 hover:underline">
            Go to login
          </Link>
        </p>
      </AuthCard>
    );
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("The passwords don't match.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const agent = await acceptInvite(token!, password);
      navigate(homePath(agent), { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
      setSubmitting(false);
    }
  }

  return (
    <AuthCard subtitle="Choose a password to finish setting up your account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-col">
          <label htmlFor="password">New password</label>
          <input
            type="password"
            id="password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
            aria-describedby="password-hint"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authInputClassName}
          />
          <p id="password-hint" className="mt-1 text-xs text-gray-500">
            At least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>
        <div className="flex flex-col">
          <label htmlFor="confirmation">Repeat the password</label>
          <input
            type="password"
            id="confirmation"
            required
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            className={authInputClassName}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Saving…" : "Set password and log in"}
        </Button>
      </form>
    </AuthCard>
  );
}

export default AcceptInvitePage;
