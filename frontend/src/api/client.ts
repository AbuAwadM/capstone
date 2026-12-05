// Every request to the backend goes through apiFetch: it adds the login token
// and turns error responses into ApiError with the server's explanation.
// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts);
// in production, vercel.json forwards it to Render.

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Set by AuthProvider when someone logs in or out. */
export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Called when the server rejects the saved token (expired, or the user was deactivated). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

export async function apiFetch<T>(
  path: string,
  { method = "GET", body, signal }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    if (response.status === 401 && authToken) onUnauthorized?.();
    throw new ApiError(response.status, await errorMessage(response));
  }
  return response.json() as Promise<T>;
}

/** FastAPI puts the reason in `detail`: a string, or a list of validation errors. */
async function errorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail) && typeof data.detail[0]?.msg === "string") {
      return data.detail[0].msg;
    }
  } catch {
    // Not JSON, e.g. a proxy error page.
  }
  return `Request failed: ${response.status} ${response.statusText}`;
}

/** A readable message for any error from a request. */
export function describeError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
