import type { BadgeOption } from "@/components/ui/OptionBadge";

// Labels and badge colours for ConversationStatus (see api/conversations.ts).
export const CONVERSATION_STATUS_OPTIONS: BadgeOption[] = [
  { value: "open", label: "Open", badgeClassName: "bg-green-100 text-green-800" },
  { value: "pending", label: "Pending", badgeClassName: "bg-amber-100 text-amber-800" },
  { value: "closed", label: "Closed" },
];
