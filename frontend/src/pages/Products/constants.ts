import type { DropDownOption } from "@/components/ui/DropDown";
import type { ProductStatus } from "@/types/product";
import type { InventorySettings } from "@/types/settings";
import { MOCK_SETTINGS } from "@/data/mocks";

// Categories and the low-stock line are set on the Settings page, so they're read from
// the same data instead of being repeated here.
// TODO: load from the settings API.
const INVENTORY_SETTINGS: InventorySettings = MOCK_SETTINGS.inventory;

export const CATEGORY_OPTIONS: DropDownOption[] = INVENTORY_SETTINGS.categories;

// At or below this many units, a product counts as low stock.
export const LOW_STOCK_THRESHOLD = INVENTORY_SETTINGS.lowStockThreshold;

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
export const AVAILABILITY_OPTIONS: DropDownOption<ProductStatus>[] = [
  { value: "active", label: "In Stock" },
  { value: "low-stock", label: "Low Stock" },
  { value: "out-of-stock", label: "Out of Stock" },
];

export const AI_VISIBILITY_OPTIONS: DropDownOption[] = [
  { value: "visible", label: "Visible to AI" },
  { value: "hidden", label: "Hidden from AI" },
];
