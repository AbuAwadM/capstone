import type { Platform } from "@/types/conversation";

// The server never sends a saved secret back, only whether one is set.
// `value` holds a new secret the admin typed in; it's sent once on save, then cleared.
export interface Secret {
  isSet: boolean;
  value: string;
}

// ---------- General ----------

export type DateFormat = "us" | "gb" | "iso"; // Nov 20, 2026 / 20 Nov 2026 / 2026-11-20
export type TimeFormat = "12h" | "24h";

export interface GeneralSettings {
  storeName: string;
  currency: string; // ISO 4217 code, e.g. "JOD"
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  // Decides when "today" starts, so order dates and Overdue are the same for everyone.
  timeZone: string; // IANA name, e.g. "Asia/Amman"
}

// ---------- Orders & delivery ----------

export interface CityDeliveryFee {
  city: string;
  fee: number;
}

export interface OrderSettings {
  defaultDeliveryFee: number;
  cityFees: CityDeliveryFee[]; // overrides the default for these cities
  freeDeliveryEnabled: boolean;
  freeDeliveryThreshold: number; // order subtotal (items only) that ships free
  // Pre-fills a new order's expected delivery date; the AI quotes it to customers.
  expectedDeliveryDays: number;
}

// ---------- Inventory ----------

export interface ProductCategory {
  value: string; // stored on each product
  label: string;
}

export interface InventorySettings {
  lowStockThreshold: number; // at or below this many units, a product is Low Stock
  categories: ProductCategory[];
}

// ---------- Channels ----------

export interface ChannelSettings {
  enabled: boolean;
  fields: Record<string, string>; // IDs that aren't secret, e.g. the WhatsApp phone number ID
  secrets: Record<string, Secret>; // tokens and app secrets
  verifyToken: string | null; // made by the server; pasted into Meta's webhook setup
}

export type ChannelsSettings = Record<Platform, ChannelSettings>;

// ---------- AI provider ----------

export type AIProvider = "anthropic" | "openai";

export interface AIProviderSettings {
  apiKey: Secret;
  model: string;
}

export interface AISettings {
  provider: AIProvider; // the one every AI agent uses
  // Kept per provider, so switching back doesn't lose the other key.
  providers: Record<AIProvider, AIProviderSettings>;
}

// ---------- Notifications ----------

export type NotificationEvent =
  | "handoff" // a conversation was switched to Human Mode
  | "draftReview" // a Review First draft is waiting for approval
  | "newOrder"
  | "lowStock"
  | "overdueOrder";

export type NotificationRecipients = "everyone" | "admins";

export type NotificationSettings = Record<
  NotificationEvent,
  { enabled: boolean; recipients: NotificationRecipients }
>;

// ---------- Permissions ----------

// What the Agent role may do. Admins can always do everything.
export type AgentPermission =
  | "switchAiMode"
  | "viewDashboard"
  | "viewOrders"
  | "manageOrders"
  | "viewCustomers"
  | "viewProducts"
  | "manageProducts";

export type PermissionSettings = Record<AgentPermission, boolean>;

export interface Settings {
  general: GeneralSettings;
  orders: OrderSettings;
  inventory: InventorySettings;
  channels: ChannelsSettings;
  ai: AISettings;
  notifications: NotificationSettings;
  permissions: PermissionSettings;
}

export type SettingsSection = keyof Settings;
