import type { BadgeOption } from "@/components/ui/OptionBadge";
import type { AIMode, ConversationStatus } from "@/types/conversation";

// Labels and badge colours for ConversationStatus (see api/conversations.ts).
export const CONVERSATION_STATUS_OPTIONS: BadgeOption<ConversationStatus>[] = [
  { value: "open", label: "Open", badgeClassName: "bg-green-100 text-green-800" },
  { value: "pending", label: "Pending", badgeClassName: "bg-amber-100 text-amber-800" },
  { value: "closed", label: "Closed" },
];

// Labels for AIMode, matching the Review First / Auto-Send buttons in the conversation header.
export const AI_MODE_OPTIONS: (BadgeOption<AIMode> & { description: string })[] = [
  {
    value: "review_first",
    label: "Review First",
    description: "The AI drafts each reply and a human agent approves it.",
  },
  {
    value: "auto_send",
    label: "Auto-Send",
    description: "The AI sends replies on its own.",
  },
];
