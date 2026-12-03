import type { Platform } from "@/types/conversation";
import type { DropDownOption } from "@/components/ui/DropDown";

// One label and badge colour per messaging platform, used by the inbox and the Customers page.
export const PLATFORMS: Record<Platform, { label: string; badgeClassName: string }> = {
  whatsapp: { label: "WhatsApp", badgeClassName: "bg-green-100 text-green-700" },
  instagram: { label: "Instagram", badgeClassName: "bg-pink-100 text-pink-700" },
  facebook: { label: "Facebook", badgeClassName: "bg-blue-100 text-blue-700" },
  telegram: { label: "Telegram", badgeClassName: "bg-sky-100 text-sky-700" },
};

export const PLATFORM_OPTIONS: DropDownOption[] = Object.entries(PLATFORMS).map(
  ([value, { label }]) => ({ value, label }),
);

export const ALL_PLATFORMS = Object.keys(PLATFORMS) as Platform[];
