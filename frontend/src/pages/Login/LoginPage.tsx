import { useState } from "react";
import { Navigate, useLocation, type Location } from "react-router";
import { ApiError, describeError } from "@/api/client";
import Button from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/routes/paths";

const inputClassName =
  "mt-1 px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500";

function LoginPage() {
  const { status, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ProtectedRoute sends the page you tried to open, so you land there after logging in.
  const from = (location.state as { from?: Location } | null)?.from;
  if (status === "authenticated") {
    return <Navigate to={from ? `${from.pathname}${from.search}` : PATHS.dashboard} replace />;
  }

  async function handleLogin(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (loginError) {
      setError(
        loginError instanceof ApiError && loginError.status === 401
          ? "Wrong email or password."
          : describeError(loginError, "Couldn't log in. Try again."),
      );
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex justify-center items-center h-screen bg-gray-50">
      <div className="w-full max-w-100 p-12 bg-white rounded-xl shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-4xl font-bold text-gray-900 my-2">Omnishop</h1>
          <p className="text-gray-600">Log in to your account</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4" noValidate>
          <div className="flex flex-col">
            <label htmlFor="email">Email</label>
            <input
              type="email"
              id="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="flex flex-col">
            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClassName}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Logging in..." : "Login"}
          </Button>
        </form>
      </div>
    </div>
  );
}

export default LoginPage;
