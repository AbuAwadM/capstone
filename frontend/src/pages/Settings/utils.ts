import type { Platform } from "@/types/conversation";
import { ALL_PLATFORMS } from "@/constants/platforms";
import type {
  AISettings,
  ChannelSettings,
  ChannelsSettings,
  DateFormat,
  InventorySettings,
  Secret,
  Settings,
  SettingsSection,
  TimeFormat,
} from "@/types/settings";
import { AI_PROVIDERS, CHANNEL_SETUP } from "./constants";
import type { SettingsProblem } from "./types";

/** A secret counts as set if one is saved or a new one has been typed in. */
export function hasSecret(secret: Secret): boolean {
  return secret.isSet || secret.value.trim() !== "";
}

export type ChannelStatus = "configured" | "incomplete" | "off";

/**
 * Pass the SAVED channel: "configured" only means every field and secret was saved.
 * TODO: whether the channel really connects (token valid, webhook verified) comes from the server.
 */
export function getChannelStatus(platform: Platform, channel: ChannelSettings): ChannelStatus {
  if (!channel.enabled) return "off";
  const setup = CHANNEL_SETUP[platform];
  const complete =
    setup.fields.every(({ key }) => (channel.fields[key] ?? "").trim() !== "") &&
    setup.secrets.every(({ key }) => channel.secrets[key] && hasSecret(channel.secrets[key]));
  return complete ? "configured" : "incomplete";
}

/** Where the backend receives messages from each channel. */
export function webhookUrl(platform: Platform): string {
  // Meta calls the public backend, not this frontend. VITE_API_URL is that backend's base URL;
  // without it (local dev, frontend and API on one origin) fall back to this page's origin.
  const base: string = import.meta.env.VITE_API_URL || window.location.origin;
  return `${base.replace(/\/+$/, "")}/api/webhooks/${platform}`;
}

// Locales that produce each date format with Intl; en-CA writes dates as 2026-11-20.
const DATE_LOCALES: Record<DateFormat, string> = { us: "en-US", gb: "en-GB", iso: "en-CA" };

/** A sample date and time in the chosen format and time zone, for the preview line. */
export function previewDateTime(
  date: Date,
  dateFormat: DateFormat,
  timeFormat: TimeFormat,
  timeZone: string,
): string {
  const day = date.toLocaleDateString(DATE_LOCALES[dateFormat], {
    timeZone,
    ...(dateFormat === "iso"
      ? { year: "numeric", month: "2-digit", day: "2-digit" }
      : { year: "numeric", month: "short", day: "numeric" }),
  });
  const time = date.toLocaleTimeString("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: timeFormat === "12h",
  });
  return `${day}, ${time}`;
}

export function previewPrice(value: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
}

/** "Home & Garden" → "home-garden", made unique against the existing values. */
export function toCategoryValue(label: string, taken: string[]): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "category";
  let value = base;
  for (let n = 2; taken.includes(value); n++) value = `${base}-${n}`;
  return value;
}

function isMissingNumber(value: number, min = 0): boolean {
  return Number.isNaN(value) || value < min;
}

/** Index of the first repeated value (the later copy), or -1. */
function findDuplicate(values: string[]): number {
  return values.findIndex((value, index) => values.indexOf(value) !== index);
}

/** Checks one section before it's saved. Returns the first problem, or null. */
export function validateSection(
  section: SettingsSection,
  settings: Settings,
): SettingsProblem | null {
  switch (section) {
    case "general":
      return settings.general.storeName.trim()
        ? null
        : { message: "Enter the store name.", field: "storeName" };

    case "orders": {
      const { defaultDeliveryFee, cityFees, freeDeliveryEnabled, freeDeliveryThreshold, expectedDeliveryDays } =
        settings.orders;
      if (isMissingNumber(defaultDeliveryFee))
        return { message: "Enter a default delivery fee of 0 or more.", field: "defaultDeliveryFee" };
      const cities = cityFees.map((row) => row.city.trim().toLowerCase());
      const emptyCity = cities.findIndex((city) => !city);
      if (emptyCity !== -1)
        return {
          message: "Enter a city name for every city fee, or remove the empty row.",
          field: `cityFees.${emptyCity}.city`,
        };
      const repeatedCity = findDuplicate(cities);
      if (repeatedCity !== -1)
        return { message: "Each city can only have one delivery fee.", field: `cityFees.${repeatedCity}.city` };
      const missingFee = cityFees.findIndex((row) => isMissingNumber(row.fee));
      if (missingFee !== -1)
        return { message: "Enter a fee of 0 or more for every city.", field: `cityFees.${missingFee}.fee` };
      if (freeDeliveryEnabled && isMissingNumber(freeDeliveryThreshold, 0.01))
        return { message: "Enter the order subtotal that gets free delivery.", field: "freeDeliveryThreshold" };
      if (isMissingNumber(expectedDeliveryDays) || !Number.isInteger(expectedDeliveryDays))
        return {
          message: "Enter the expected delivery time as a whole number of days.",
          field: "expectedDeliveryDays",
        };
      return null;
    }

    case "inventory": {
      const { lowStockThreshold, categories } = settings.inventory;
      if (isMissingNumber(lowStockThreshold) || !Number.isInteger(lowStockThreshold))
        return { message: "Enter the low-stock threshold as a whole number.", field: "lowStockThreshold" };
      const labels = categories.map((c) => c.label.trim().toLowerCase());
      const emptyLabel = labels.findIndex((label) => !label);
      if (emptyLabel !== -1)
        return { message: "Every category needs a name.", field: `categories.${emptyLabel}` };
      const repeatedLabel = findDuplicate(labels);
      if (repeatedLabel !== -1)
        return { message: "Two categories have the same name.", field: `categories.${repeatedLabel}` };
      return null;
    }

    case "ai": {
      const { provider, providers } = settings.ai;
      const { label } = AI_PROVIDERS[provider];
      if (!hasSecret(providers[provider].apiKey))
        return { message: `Enter an API key for ${label}.`, field: "apiKey" };
      if (!providers[provider].model.trim())
        return { message: `Choose a model for ${label}.`, field: "model" };
      return null;
    }

    default:
      return null;
  }
}

// After a save a new secret counts as set, and its typed value is dropped so it never stays in the browser.
function clearSecret(secret: Secret): Secret {
  return { isSet: hasSecret(secret), value: "" };
}

function cleanChannels(channels: ChannelsSettings): ChannelsSettings {
  const next = { ...channels };
  for (const platform of ALL_PLATFORMS) {
    const channel = channels[platform];
    next[platform] = {
      ...channel,
      fields: Object.fromEntries(Object.entries(channel.fields).map(([k, v]) => [k, v.trim()])),
      secrets: Object.fromEntries(
        Object.entries(channel.secrets).map(([k, secret]) => [k, clearSecret(secret)]),
      ),
    };
  }
  return next;
}

function cleanAI(ai: AISettings): AISettings {
  const { anthropic, openai } = ai.providers;
  return {
    ...ai,
    providers: {
      anthropic: { model: anthropic.model.trim(), apiKey: clearSecret(anthropic.apiKey) },
      openai: { model: openai.model.trim(), apiKey: clearSecret(openai.apiKey) },
    },
  };
}

// Categories added since the last save get their stored value from their name.
function cleanInventory(draft: InventorySettings, saved: InventorySettings): InventorySettings {
  const savedValues = saved.categories.map((c) => c.value);
  const taken = [...savedValues];
  const categories = draft.categories.map((category) => {
    const label = category.label.trim();
    if (savedValues.includes(category.value)) return { ...category, label };
    const value = toCategoryValue(label, taken);
    taken.push(value);
    return { value, label };
  });
  return { ...draft, categories };
}

/**
 * The saved settings once one (already validated) section is saved: text trimmed, typed secrets
 * dropped, and a hidden empty number (free-delivery threshold while it's off) kept at its saved value.
 */
export function prepareForSave(section: SettingsSection, draft: Settings, saved: Settings): Settings {
  switch (section) {
    case "general":
      return { ...saved, general: { ...draft.general, storeName: draft.general.storeName.trim() } };
    case "orders": {
      const orders = draft.orders;
      return {
        ...saved,
        orders: {
          ...orders,
          cityFees: orders.cityFees.map((row) => ({ ...row, city: row.city.trim() })),
          freeDeliveryThreshold: Number.isNaN(orders.freeDeliveryThreshold)
            ? saved.orders.freeDeliveryThreshold
            : orders.freeDeliveryThreshold,
        },
      };
    }
    case "inventory":
      return { ...saved, inventory: cleanInventory(draft.inventory, saved.inventory) };
    case "channels":
      return { ...saved, channels: cleanChannels(draft.channels) };
    case "ai":
      return { ...saved, ai: cleanAI(draft.ai) };
    case "notifications":
      return { ...saved, notifications: draft.notifications };
    case "permissions":
      return { ...saved, permissions: draft.permissions };
  }
}
