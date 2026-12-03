import {
  Bell,
  Boxes,
  Plug,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { Platform } from "@/types/conversation";
import type { DropDownOption } from "@/components/ui/DropDown";
import type {
  AgentPermission,
  AIProvider,
  DateFormat,
  NotificationEvent,
  NotificationRecipients,
  SettingsSection,
  TimeFormat,
} from "@/types/settings";

// Search param that keeps the open section in the URL, e.g. /settings?section=channels.
export const SECTION_PARAM = "section";

export const SECTIONS: {
  key: SettingsSection;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    key: "general",
    label: "General",
    description: "Store name, currency, and how dates and times are shown.",
    icon: SlidersHorizontal,
  },
  {
    key: "orders",
    label: "Orders & delivery",
    description: "Delivery fees and expected delivery time for new orders.",
    icon: Truck,
  },
  {
    key: "inventory",
    label: "Inventory",
    description: "When products count as low stock, and the product categories.",
    icon: Boxes,
  },
  {
    key: "channels",
    label: "Channels",
    description: "Connect the messaging accounts customers write to.",
    icon: Plug,
  },
  {
    key: "ai",
    label: "AI provider",
    description: "The AI service and model that power every AI agent.",
    icon: Sparkles,
  },
  {
    key: "notifications",
    label: "Notifications",
    description: "Which events show an alert in the app, and who gets them.",
    icon: Bell,
  },
  {
    key: "permissions",
    label: "Permissions",
    description: "What the Agent role can do. Admins can always do everything.",
    icon: ShieldCheck,
  },
];

// ---------- General ----------

// Currencies for the shop's region plus the common international ones. Names come from the browser.
const CURRENCY_CODES = ["JOD", "USD", "EUR", "SAR", "AED", "EGP"];

// Built on first use rather than at import, so the Intl lookups don't run on every app load.
let currencyOptions: DropDownOption[] | null = null;
export function getCurrencyOptions(): DropDownOption[] {
  if (!currencyOptions) {
    const names = new Intl.DisplayNames(["en"], { type: "currency" });
    currencyOptions = CURRENCY_CODES.map((code) => ({
      value: code,
      label: `${code} — ${names.of(code)}`,
    }));
  }
  return currencyOptions;
}

let timeZoneOptions: DropDownOption[] | null = null;
export function getTimeZoneOptions(): DropDownOption[] {
  timeZoneOptions ??= Intl.supportedValuesOf("timeZone").map((zone) => ({
    value: zone,
    label: zone.replaceAll("_", " "),
  }));
  return timeZoneOptions;
}

export const DATE_FORMAT_OPTIONS: DropDownOption<DateFormat>[] = [
  { value: "us", label: "Nov 20, 2026" },
  { value: "gb", label: "20 Nov 2026" },
  { value: "iso", label: "2026-11-20" },
];

export const TIME_FORMAT_OPTIONS: DropDownOption<TimeFormat>[] = [
  { value: "12h", label: "12-hour (2:30 PM)" },
  { value: "24h", label: "24-hour (14:30)" },
];

// ---------- Channels ----------

interface ChannelSetup {
  description: string;
  fields: { key: string; label: string }[];
  secrets: { key: string; label: string }[];
  // Meta channels need the webhook URL and verify token pasted into the Meta app;
  // Telegram's webhook is registered by the server when the bot token is saved.
  webhook: "meta" | "automatic";
}

export const CHANNEL_SETUP: Record<Platform, ChannelSetup> = {
  whatsapp: {
    description: "WhatsApp Business Cloud API, from your Meta app.",
    fields: [
      { key: "phoneNumberId", label: "Phone number ID" },
      { key: "businessAccountId", label: "WhatsApp Business Account ID" },
    ],
    secrets: [
      { key: "accessToken", label: "Access token" },
      { key: "appSecret", label: "App secret" },
    ],
    webhook: "meta",
  },
  instagram: {
    description: "Instagram messages, through the Facebook Page linked to the account.",
    fields: [{ key: "accountId", label: "Instagram account ID" }],
    secrets: [
      { key: "pageAccessToken", label: "Page access token" },
      { key: "appSecret", label: "App secret" },
    ],
    webhook: "meta",
  },
  facebook: {
    description: "Messenger conversations with your Facebook Page.",
    fields: [{ key: "pageId", label: "Page ID" }],
    secrets: [
      { key: "pageAccessToken", label: "Page access token" },
      { key: "appSecret", label: "App secret" },
    ],
    webhook: "meta",
  },
  telegram: {
    description: "A Telegram bot made with @BotFather.",
    fields: [],
    secrets: [{ key: "botToken", label: "Bot token" }],
    webhook: "automatic",
  },
};

// ---------- AI provider ----------

export const AI_PROVIDERS: Record<
  AIProvider,
  { label: string; keyPlaceholder: string; models: DropDownOption[] | null }
> = {
  anthropic: {
    label: "Anthropic (Claude)",
    keyPlaceholder: "sk-ant-...",
    models: [
      { value: "claude-opus-5-5", label: "Claude Opus 5.5 (recommended)" },
      { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" },
      { value: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
      { value: "claude-fable-5-2", label: "Claude Fable 5.2" },
    ],
  },
  // No fixed list: the admin types the model ID from OpenAI's docs.
  openai: { label: "OpenAI", keyPlaceholder: "sk-...", models: null },
};

const AI_PROVIDER_KEYS: AIProvider[] = ["anthropic", "openai"];
export const AI_PROVIDER_OPTIONS: DropDownOption<AIProvider>[] = AI_PROVIDER_KEYS.map((value) => ({
  value,
  label: AI_PROVIDERS[value].label,
}));

// ---------- Notifications ----------

export const NOTIFICATION_EVENTS: {
  key: NotificationEvent;
  label: string;
  description: string;
}[] = [
  {
    key: "handoff",
    label: "Chat needs a human",
    description: "A conversation is switched to Human Mode.",
  },
  {
    key: "draftReview",
    label: "AI reply waiting for approval",
    description: "An AI agent in Review First mode has drafted a reply.",
  },
  { key: "newOrder", label: "New order", description: "An order is placed by an AI or human agent." },
  {
    key: "lowStock",
    label: "Low or out of stock",
    description: "A product drops to the low-stock threshold or runs out.",
  },
  {
    key: "overdueOrder",
    label: "Order overdue",
    description: "An open order passes its expected delivery date.",
  },
];

export const RECIPIENT_OPTIONS: DropDownOption<NotificationRecipients>[] = [
  { value: "everyone", label: "Everyone" },
  { value: "admins", label: "Admins only" },
];

// ---------- Permissions ----------

export interface PermissionRow {
  label: string;
  // Configurable for the Agent role. Without a key the row is fixed (see `agent`).
  key?: AgentPermission;
  // For fixed rows: whether the Agent role has it.
  agent?: boolean;
  // Needs this permission on first, e.g. editing orders needs seeing them.
  requires?: AgentPermission;
}

export const PERMISSION_GROUPS: { label: string; rows: PermissionRow[] }[] = [
  {
    label: "Agent Console",
    rows: [
      { label: "Reply to customers", agent: true },
      { key: "switchAiMode", label: "Switch a conversation's AI mode" },
    ],
  },
  {
    label: "Orders",
    rows: [
      { key: "viewOrders", label: "View orders" },
      { key: "manageOrders", label: "Create orders and change their delivery", requires: "viewOrders" },
    ],
  },
  { label: "Customers", rows: [{ key: "viewCustomers", label: "View customers" }] },
  {
    label: "Products",
    rows: [
      { key: "viewProducts", label: "View products" },
      {
        key: "manageProducts",
        label: "Edit products, stock and AI visibility",
        requires: "viewProducts",
      },
    ],
  },
  { label: "Dashboard", rows: [{ key: "viewDashboard", label: "View sales dashboard" }] },
  {
    label: "Administration",
    rows: [
      { label: "Manage agents", agent: false },
      { label: "Change settings", agent: false },
    ],
  },
];
