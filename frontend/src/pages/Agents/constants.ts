import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { BadgeOption } from "@/components/ui/OptionBadge";
import { SOURCE_OPTIONS } from "@/pages/Orders/constants";

// An empty string means "no filter" — it's the value of each control's placeholder.
export const EMPTY_FILTERS: FilterValues = {
  query: "",
  kind: "",
  role: "",
  status: "",
};

// Same values, labels and colours as an order's Source, so "AI agent" looks the same on both pages.
// Human first: it's the default when adding an agent.
export const KIND_OPTIONS: BadgeOption[] = ["human", "ai"].map(
  (kind) => SOURCE_OPTIONS.find((option) => option.value === kind)!,
);

export const ROLE_OPTIONS: BadgeOption[] = [
  { value: "admin", label: "Admin", badgeClassName: "bg-indigo-100 text-indigo-800" },
  { value: "agent", label: "Agent" },
];

// Short explanations shown under the role picker.
export const ROLE_DESCRIPTIONS: Record<string, string> = {
  admin: "Manages agents, products and settings, and replies in the Agent Console.",
  agent: "Replies to customers in the Agent Console.",
};

// Covers both HumanAgentStatus and AIAgentStatus, so one filter and one badge work for every row.
export const STATUS_OPTIONS: BadgeOption[] = [
  { value: "active", label: "Active", badgeClassName: "bg-green-100 text-green-800" },
  { value: "invited", label: "Invited", badgeClassName: "bg-amber-100 text-amber-800" },
  { value: "paused", label: "Paused" },
  { value: "deactivated", label: "Deactivated" },
];
