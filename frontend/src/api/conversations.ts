// Types mirror backend/modules/conversations/schemas.py.
import { apiFetch } from "./client";

export type Platform = "whatsapp" | "instagram" | "facebook" | "telegram";
/** "test": the Agent Console's Test Customer, who exists only in this app (no channel). */
export type ConversationPlatform = Platform | "test";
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
  platform: ConversationPlatform;
  status: ConversationStatus;
  ai_mode: AIMode;
  ai_paused: boolean;
  last_message_at: string; // ISO date
  /** A public comment on a post: the reply is public too. */
  is_comment: boolean;
  customer: CustomerSummary;
}

export type Sender = "customer" | "agent";

export interface Message {
  id: number;
  conversation_id: number;
  sender: Sender;
  text: string;
  created_at: string; // ISO date
}

/** An open conversation: the inbox row plus its messages, oldest first (ConversationDetail). */
export interface ConversationDetail extends Conversation {
  messages: Message[];
}

/** Changes from the conversation header; only what changed is sent (ConversationUpdate). */
export type ConversationUpdate = Partial<
  Pick<Conversation, "title" | "status" | "ai_mode" | "ai_paused">
>;

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/conversations";

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export function fetchConversations(signal?: AbortSignal) {
  return getJson<Conversation[]>(BASE_URL, signal);
}

/** One customer's conversations, newest activity first (the customer side panel). */
export function fetchCustomerConversations(customerId: number, signal?: AbortSignal) {
  return getJson<Conversation[]>(`${BASE_URL}?customer_id=${customerId}`, signal);
}

export function fetchConversation(id: number, signal?: AbortSignal) {
  return getJson<ConversationDetail>(`${BASE_URL}/${id}`, signal);
}

async function sendJson<T>(method: "POST" | "PATCH", url: string, body: unknown): Promise<T> {
  const response = await apiFetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail ?? "Request failed");
  return data as T;
}

/** Sends a reply to the customer on their channel. */
export function postMessage(id: number, text: string) {
  return sendJson<Message>("POST", `${BASE_URL}/${id}/messages`, { text });
}

/** The Test Customer's chat; the backend makes it the first time. */
export function ensureTestConversation() {
  return sendJson<Conversation>("POST", `${BASE_URL}/test-customer`, {});
}

/** Writes in the Test Customer's chat as the customer; the AI answers in Auto-Send. */
export function postCustomerMessage(id: number, text: string) {
  return sendJson<Message>("POST", `${BASE_URL}/${id}/customer-messages`, { text });
}

/** Saves changes from the conversation header, e.g. Resolve. */
export function patchConversation(id: number, changes: ConversationUpdate) {
  return sendJson<Conversation>("PATCH", `${BASE_URL}/${id}`, changes);
}
