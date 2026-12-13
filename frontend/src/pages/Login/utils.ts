// Shared by the login and accept-invite pages.

export const authInputClassName =
  "mt-1 px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500";

/** The message to show for a failed request: the backend's, or a network one. */
export function errorMessage(error: unknown): string {
  // fetch throws a TypeError when the server can't be reached at all.
  if (error instanceof TypeError) return "Can't reach the server. Check your connection and try again.";
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
