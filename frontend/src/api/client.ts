// Every request to the backend goes through apiFetch.
//
// The login is an httpOnly cookie: the browser sends it with every /api request by
// itself, and page scripts can't read it. When the backend answers 401 (the login
// expired, or the agent was deactivated), apiFetch tells the AuthProvider, which
// sends the user back to the login page.

let onUnauthorized: (() => void) | null = null;

/** Set by the AuthProvider; null removes it. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 401) onUnauthorized?.();
  return response;
}
