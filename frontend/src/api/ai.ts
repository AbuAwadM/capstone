// The admin AI Assistant (backend/integrations/ai_agent/router.py).
import { apiFetch } from "./client";

/** One earlier message, sent back as context; the backend keeps no history. */
export interface AiHistoryItem {
  role: "user" | "assistant";
  content: string;
}

// The backend takes the last 10 messages, each up to 2000 characters.
export const AI_HISTORY_LIMIT = 10;
export const AI_HISTORY_MAX_CHARS = 2000;

/** Ask the AI Assistant (admins only). Returns its reply. */
export async function askAiAssistant(
  message: string,
  history: AiHistoryItem[],
): Promise<string> {
  const response = await apiFetch("/api/ai/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string" ? data.detail : "The AI didn't answer",
    );
  }
  return data.reply ?? "I can't answer that.";
}
