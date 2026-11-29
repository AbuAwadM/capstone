import type { DropDownOption } from "@/components/ui/DropDown";
import type { ProductStatus } from "@/types/product";

export const CATEGORY_OPTIONS: DropDownOption[] = [
  { value: "electronics", label: "Electronics" },
  { value: "clothing", label: "Clothing" },
  { value: "home", label: "Home" },
];

// Badge and stock-bar colours share one entry per status so they always match.
export const STOCK_STATUS_STYLES: Record<
  ProductStatus,
  { label: string; badgeClassName: string; barClassName: string }
> = {
  active: {
    label: "Active",
    badgeClassName: "bg-green-100 text-green-800",
    barClassName: "bg-green-500",
  },
  "low-stock": {
    label: "Low Stock",
    badgeClassName: "bg-amber-100 text-amber-800",
    barClassName: "bg-amber-500",
  },
  "out-of-stock": {
    label: "Out of Stock",
    badgeClassName: "bg-red-100 text-red-800",
    barClassName: "bg-red-500",
  },
};

// Values match ProductStatus, so the filter can compare against getStockStatus.
export const AVAILABILITY_OPTIONS: DropDownOption[] = [
  { value: "active", label: "In Stock" },
  { value: "low-stock", label: "Low Stock" },
  { value: "out-of-stock", label: "Out of Stock" },
];

export const AI_VISIBILITY_OPTIONS: DropDownOption[] = [
  { value: "visible", label: "Visible to AI" },
  { value: "hidden", label: "Hidden from AI" },
];
