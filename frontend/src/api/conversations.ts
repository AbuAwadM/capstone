// Types mirror backend/modules/conversations/schemas.py.
import { apiFetch } from "./client";

export type Platform = "whatsapp" | "instagram" | "facebook" | "telegram";
export type ConversationStatus = "open" | "pending" | "closed";
export type AIMode = "review_first" | "auto_send";

export interface CustomerSummary {
  id: number;
  name: string;
  profile_picture_url: string | null;
}

export interface Conversation {
  id: number;
  title: string;
  platform: Platform;
  status: ConversationStatus;
  ai_mode: AIMode;
  ai_paused: boolean;
  last_message_at: string; // ISO date
  customer: CustomerSummary;
}

// "agent" is a person replying in the Agent Console, "ai" an AI agent.
export type Sender = "customer" | "agent" | "ai";

// Customer messages are "received". Replies start "pending" and become "sent"
// once the platform accepts them, or "failed" with the reason in `error`.
export type MessageStatus = "received" | "pending" | "sent" | "failed";

export interface Message {
  id: number;
  conversation_id: number;
  sender: Sender;
  text: string;
  created_at: string; // ISO date
  status: MessageStatus;
  error: string | null;
}

/** An open conversation: the inbox row plus its messages, oldest first (ConversationDetail). */
export interface ConversationDetail extends Conversation {
  messages: Message[];
}

/** Changes from the conversation header; only what changed is sent (ConversationUpdate). */
export type ConversationUpdate = Partial<
  Pick<Conversation, "title" | "status" | "ai_mode" | "ai_paused">
>;

const BASE_PATH = "/conversations";

export function fetchConversations(signal?: AbortSignal) {
  return apiFetch<Conversation[]>(BASE_PATH, { signal });
}

export function fetchConversation(id: number, signal?: AbortSignal) {
  return apiFetch<ConversationDetail>(`${BASE_PATH}/${id}`, { signal });
}

/** PATCH: only the fields in `changes` are updated. Returns the saved conversation. */
export function updateConversation(id: number, changes: ConversationUpdate) {
  return apiFetch<Conversation>(`${BASE_PATH}/${id}`, { method: "PATCH", body: changes });
}

/**
 * Reply on the conversation's platform. The reply is always saved; if the platform
 * refused it, it comes back with status "failed" and the reason in `error`.
 */
export function sendMessage(conversationId: number, text: string) {
  return apiFetch<Message>(`${BASE_PATH}/${conversationId}/messages`, {
    method: "POST",
    body: { text },
  });
}
