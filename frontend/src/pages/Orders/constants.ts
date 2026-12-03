import type { OrderStatus } from "@/types/order";
import type { BadgeOption } from "@/components/ui/OptionBadge";
import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";

// An empty string means "no filter" — it's the value of each control's placeholder.
export const EMPTY_FILTERS: FilterValues = {
  query: "",
  status: "",
  payment: "",
  source: "",
};

// Edit labels and colours here — the filters and the table both read from these lists.
export const STATUS_OPTIONS: BadgeOption[] = [
  { value: "pending", label: "Pending" },
  {
    value: "processing",
    label: "Processing",
    badgeClassName: "bg-blue-100 text-blue-800",
  },
  {
    value: "shipped",
    label: "Shipped",
    badgeClassName: "bg-indigo-100 text-indigo-800",
  },
  {
    value: "delivered",
    label: "Delivered",
    badgeClassName: "bg-green-100 text-green-800",
  },
  {
    value: "cancelled",
    label: "Cancelled",
    badgeClassName: "bg-amber-100 text-amber-800",
  },
  {
    value: "returned",
    label: "Returned",
    badgeClassName: "bg-rose-100 text-rose-800",
  },
];

// "Overdue" isn't a status: it's shown next to the status of an open order whose
// expected delivery date has passed, and the Status filter can pick it out.
export const OVERDUE_FILTER_VALUE = "overdue";
export const OVERDUE_BADGE_CLASS_NAME = "bg-red-100 text-red-800";

export const STATUS_FILTER_OPTIONS: BadgeOption[] = [
  ...STATUS_OPTIONS,
  { value: OVERDUE_FILTER_VALUE, label: "Overdue" },
];

export const PAYMENT_OPTIONS: BadgeOption[] = [
  { value: "paid", label: "Paid", badgeClassName: "bg-green-100 text-green-800" },
  { value: "unpaid", label: "Unpaid", badgeClassName: "bg-red-100 text-red-800" },
  {
    value: "refunded",
    label: "Refunded",
    badgeClassName: "bg-amber-100 text-amber-800",
  },
];

export const SOURCE_OPTIONS: BadgeOption[] = [
  { value: "ai", label: "AI agent", badgeClassName: "bg-purple-100 text-purple-800" },
  { value: "human", label: "Human agent", badgeClassName: "bg-sky-100 text-sky-800" },
];

// The happy path an order moves through. Labels come from STATUS_OPTIONS, so
// renaming a status there renames its progress step too.
export const ORDER_STEPS = [
  "pending",
  "processing",
  "shipped",
  "delivered",
] as const satisfies readonly OrderStatus[];
