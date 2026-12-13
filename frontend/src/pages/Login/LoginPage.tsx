import { useState } from "react";
import { Navigate, useLocation, type Location } from "react-router";
import Button from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import { homePath } from "../../routes/access";
import AuthCard from "./AuthCard";
import { authInputClassName, errorMessage } from "./utils";

function LoginPage() {
  const { agent, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Still checking whether they're already logged in.
  if (agent === undefined) return null;
  // Logged in (already, or just now): back to the page that sent them here, or home.
  if (agent) {
    const from = (location.state as { from?: Location } | null)?.from;
    return <Navigate to={from ? from.pathname + from.search : homePath(agent)} replace />;
  }

  async function handleLogin(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      // The agent is now set, so the next render redirects.
    } catch (failure) {
      setError(errorMessage(failure));
      setSubmitting(false);
    }
  }

  return (
    <AuthCard subtitle="Log in to your account">
      <form onSubmit={handleLogin} className="space-y-4">
        <div className="flex flex-col">
          <label htmlFor="email">Email</label>
          <input
            type="email"
            id="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={authInputClassName}
          />
        </div>
        <div className="flex flex-col">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authInputClassName}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </AuthCard>
  );
}

export default LoginPage;
