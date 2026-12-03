import type { Column } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import Badge from "@/components/ui/Badge";
import Toggle from "@/components/ui/Toggle";
import type { Product } from "@/types/product";
import { formatPrice } from "@/utils/format";
import { getOptionLabel } from "@/utils/options";
import ProgressBar from "@/components/ui/ProgressBar";
import Thumbnail from "@/components/ui/Thumbnail";
import { CATEGORY_OPTIONS, STOCK_STATUS_STYLES } from "./constants";
import { getStockStatus } from "./utils";

interface ProductColumnsOptions {
  // Bars are scaled against this, so it stays the same while filtering.
  maxStock: number;
  onToggleVisibleToAi: (id: string, visible: boolean) => void;
}

export function getProductColumns({
  maxStock,
  onToggleVisibleToAi,
}: ProductColumnsOptions): Column<Product>[] {
  return [
    {
      key: "product",
      header: "Product",
      render: (product) => (
        <div className="flex items-center gap-3">
          {/* Dropped on phones so the key columns fit without scrolling sideways. */}
          <div className="hidden sm:block shrink-0">
            <Thumbnail src={product.imageUrl} />
          </div>
          <div className="flex flex-col">
            <span className="font-medium text-gray-900">{product.name}</span>
            {product.sku && (
              <span className="text-xs text-gray-500">{product.sku}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (product) => getOptionLabel(CATEGORY_OPTIONS, product.category),
      // Shown in the side panel, which takes a third of the width from xl; hideBelow stops at xl.
      hideBelow: "2xl",
    },
    {
      key: "price",
      header: "Price",
      render: (product) => formatPrice(product.price),
      className: "whitespace-nowrap tabular-nums",
    },
    {
      key: "stock",
      header: "Stock",
      render: (product) => (
        <ProgressBar
          value={Math.max(0, product.stock)}
          max={maxStock}
          barClassName={STOCK_STATUS_STYLES[getStockStatus(product.stock)].barClassName}
        >
          <span className={product.stock <= 0 ? "text-red-600 font-medium" : ""}>
            {product.stock}
          </span>
        </ProgressBar>
      ),
      hideBelow: "md",
    },
    {
      key: "status",
      header: "Status",
      render: (product) => {
        const status = STOCK_STATUS_STYLES[getStockStatus(product.stock)];
        return <Badge className={status.badgeClassName}>{status.label}</Badge>;
      },
      className: "whitespace-nowrap",
    },
    {
      key: "visibleToAi",
      header: "Visible to AI",
      render: (product) => (
        // Table leaves clicks and keys on the switch to the switch, so this doesn't select the row.
        <Toggle
          checked={product.visibleToAi}
          label={`Show ${product.name} to AI`}
          onChange={(visible) => onToggleVisibleToAi(product.id, visible)}
        />
      ),
      hideBelow: "sm",
    },
  ];
}
