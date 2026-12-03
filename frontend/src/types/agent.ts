import type { AIMode, Platform } from "@/types/conversation";

// "human" and "ai" match OrderSource, so orders and agents use the same words for who did the work.
export type AgentKind = "human" | "ai";

// Admin: manages agents, products and settings. Agent: works in the Agent Console.
export type AgentRole = "admin" | "agent";

// invited: the email was sent but they haven't logged in yet.
// deactivated: they can't log in, but their past replies and orders keep their name.
export type HumanAgentStatus = "active" | "invited" | "deactivated";

// paused: the AI agent stops replying and its channels go to human agents.
export type AIAgentStatus = "active" | "paused";

// A person who logs in and replies in the Agent Console. Every human agent sees every channel.
export interface HumanAgent {
  id: number;
  kind: "human";
  name: string;
  email: string;
  role: AgentRole;
  status: HumanAgentStatus;
  profilePictureUrl: string | null;
  lastActiveAt: string | null; // ISO date-time; null until their first login
  createdAt: string; // ISO date-time
}

// An AI assistant that answers customers on the channels it's given.
export interface AIAgent {
  id: number;
  kind: "ai";
  name: string;
  status: AIAgentStatus;
  // How new conversations start; an agent can still switch one conversation in the Agent Console.
  aiMode: AIMode;
  channels: Platform[];
  instructions: string; // tone, policies and what to hand over to a human
  createdAt: string; // ISO date-time
}

export type Agent = HumanAgent | AIAgent;
