// Formatting shared by every page, so prices and dates look the same everywhere.

const priceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** 149.97 → "$149.97" */
export function formatPrice(value: number): string {
  return priceFormatter.format(value);
}

/** An ISO date or date-time → "Nov 20, 2026". */
export function formatDate(iso: string): string {
  // A plain "2026-11-20" would be read as UTC midnight and could show the day before.
  const date = iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "10:30 AM" for today, "Yesterday", otherwise "Nov 5". */
export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfToday.getDate() - 1);

  if (date >= startOfToday) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  if (date >= startOfYesterday) {
    return "Yesterday";
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Placeholder avatar with the person's initials, for customers without a picture. */
export function initialsAvatar(name: string): string {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return `https://placehold.co/64?text=${encodeURIComponent(initials)}`;
}

/** "+962 79 123 4567" → "tel:+962791234567". Spaces are dropped so phones dial it correctly. */
export function toTelHref(phone: string): string {
  return `tel:${phone.replace(/\s/g, "")}`;
}
