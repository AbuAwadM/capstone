// Mirror backend/modules/conversations/schemas.py (snake_case on purpose: same as the API JSON).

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

export type Sender = "customer" | "agent";

export interface Message {
  id: number;
  conversation_id: number;
  sender: Sender;
  text: string;
  created_at: string; // ISO date
}

/** Changes from the conversation header; only what changed is sent (ConversationUpdate). */
export type ConversationUpdate = Partial<
  Pick<Conversation, "title" | "status" | "ai_mode" | "ai_paused">
>;
