import type { Platform } from "@/api/conversations";
import type { ChannelSettings, DateFormat, Secret, Settings, SettingsSection, TimeFormat } from "@/types/settings";
import { AI_PROVIDERS, CHANNEL_SETUP } from "./constants";

/** A secret counts as set if one is saved or a new one has been typed in. */
export function hasSecret(secret: Secret): boolean {
  return secret.isSet || secret.value.trim() !== "";
}

export type ChannelStatus = "connected" | "incomplete" | "off";

export function getChannelStatus(platform: Platform, channel: ChannelSettings): ChannelStatus {
  if (!channel.enabled) return "off";
  const setup = CHANNEL_SETUP[platform];
  const complete =
    setup.fields.every(({ key }) => (channel.fields[key] ?? "").trim() !== "") &&
    setup.secrets.every(({ key }) => channel.secrets[key] && hasSecret(channel.secrets[key]));
  return complete ? "connected" : "incomplete";
}

/** Where the backend receives messages from each channel. */
export function webhookUrl(platform: Platform): string {
  return `${window.location.origin}/api/webhooks/${platform}`;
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

function isMissingNumber(value: number, min = 0): boolean {
  return Number.isNaN(value) || value < min;
}

/** Checks one section before it's saved. Returns the first problem, or null. */
export function validateSection(section: SettingsSection, settings: Settings): string | null {
  switch (section) {
    case "general":
      return settings.general.storeName.trim() ? null : "Enter the store name.";

    case "orders": {
      const { defaultDeliveryFee, cityFees, freeDeliveryEnabled, freeDeliveryThreshold, expectedDeliveryDays } =
        settings.orders;
      if (isMissingNumber(defaultDeliveryFee)) return "Enter a default delivery fee of 0 or more.";
      const cities = cityFees.map((row) => row.city.trim().toLowerCase());
      if (cities.some((city) => !city)) return "Enter a city name for every city fee, or remove the empty row.";
      if (new Set(cities).size !== cities.length) return "Each city can only have one delivery fee.";
      if (cityFees.some((row) => isMissingNumber(row.fee))) return "Enter a fee of 0 or more for every city.";
      if (freeDeliveryEnabled && isMissingNumber(freeDeliveryThreshold, 0.01))
        return "Enter the order subtotal that gets free delivery.";
      if (isMissingNumber(expectedDeliveryDays) || !Number.isInteger(expectedDeliveryDays))
        return "Enter the expected delivery time as a whole number of days.";
      return null;
    }

    case "inventory": {
      const { lowStockThreshold, categories } = settings.inventory;
      if (isMissingNumber(lowStockThreshold) || !Number.isInteger(lowStockThreshold))
        return "Enter the low-stock threshold as a whole number.";
      const labels = categories.map((c) => c.label.trim().toLowerCase());
      if (labels.some((label) => !label)) return "Every category needs a name.";
      if (new Set(labels).size !== labels.length) return "Two categories have the same name.";
      return null;
    }

    case "ai": {
      const { provider, providers } = settings.ai;
      const { label } = AI_PROVIDERS[provider];
      if (!hasSecret(providers[provider].apiKey)) return `Enter an API key for ${label}.`;
      if (!providers[provider].model.trim()) return `Choose a model for ${label}.`;
      return null;
    }

    default:
      return null;
  }
}

/**
 * What the page keeps after a save: new secrets become "set" and their typed values are dropped,
 * so they never stay in the browser.
 */
export function afterSave<T>(value: T): T {
  if (Array.isArray(value)) return value.map(afterSave) as T;
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    if ("isSet" in value && "value" in value && entries.length === 2) {
      const secret = value as unknown as Secret;
      return { isSet: hasSecret(secret), value: "" } as T;
    }
    return Object.fromEntries(entries.map(([k, v]) => [k, afterSave(v)])) as T;
  }
  return value;
}
