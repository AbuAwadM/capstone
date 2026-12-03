import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Store } from "lucide-react";
import Button from "@/components/ui/Button";
import FormField, { inputClassName } from "@/components/ui/FormField";
import { MOCK_USERNAMES } from "@/data/mocks";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/routes/paths";

function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Where ProtectedRoute was sending the user before it redirected here, including ?order=… deep links.
  const redirectedFrom = location.state?.from;
  const from: string = redirectedFrom
    ? `${redirectedFrom.pathname}${redirectedFrom.search}${redirectedFrom.hash}`
    : PATHS.dashboard;

  if (user) return <Navigate to={from} replace />;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = username.trim();
    if (!name || !password) {
      setError("Enter your username and password.");
      return;
    }
    // TODO: POST credentials to the auth endpoint. Until it exists, only the username is checked.
    if (!MOCK_USERNAMES.includes(name)) {
      setError("Incorrect username or password.");
      return;
    }
    login({ username: name });
    navigate(from, { replace: true });
  }

  return (
    <div className="flex items-center justify-center min-h-dvh p-4 bg-gray-100">
      <main className="w-full max-w-sm p-8 bg-white rounded-xl shadow-sm sm:p-10">
        <div className="flex flex-col items-center gap-2 mb-8 text-center">
          <Store size={32} strokeWidth={1.5} aria-hidden="true" className="text-gray-900" />
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">OmniShop</h1>
          <p className="text-sm text-gray-600">Log in to your account</p>
        </div>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <FormField label="Username">
            {(id) => (
              <input
                id={id}
                type="text"
                autoComplete="username"
                value={username}
                aria-invalid={error ? true : undefined}
                onChange={(e) => setUsername(e.target.value)}
                className={inputClassName}
              />
            )}
          </FormField>
          <FormField label="Password">
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="current-password"
                value={password}
                aria-invalid={error ? true : undefined}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClassName}
              />
            )}
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" size="medium" className="w-full mt-2">
            Log in
          </Button>
        </form>
      </main>
    </div>
  );
}

export default LoginPage;
