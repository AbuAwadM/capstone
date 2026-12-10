import type { Column } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import Badge from "@/components/ui/Badge";
import type { DropDownOption } from "@/components/ui/DropDown";
import Toggle from "@/components/ui/Toggle";
import type { Product } from "@/types/product";
import { formatPrice } from "@/utils/format";
import ProgressBar from "@/components/ui/ProgressBar";
import Thumbnail from "@/components/ui/Thumbnail";
import { STOCK_STATUS_STYLES } from "./constants";
import { getStockStatus } from "./utils";

interface ProductColumnsOptions {
  // Bars are scaled against this, so it stays the same while filtering.
  maxStock: number;
  // Gives each category id its name.
  categoryOptions: DropDownOption[];
  onToggleVisibleToAi: (id: string, visible: boolean) => void;
}

export function getProductColumns({
  maxStock,
  categoryOptions,
  onToggleVisibleToAi,
}: ProductColumnsOptions): Column<Product>[] {
  return [
    {
      key: "product",
      header: "Product",
      render: (product) => (
        <div className="flex items-center gap-3">
          <Thumbnail src={product.imageUrl} />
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
      render: (product) =>
        categoryOptions.find((option) => option.value === product.category)?.label ??
        product.category,
    },
    {
      key: "price",
      header: "Price",
      render: (product) => formatPrice(product.price),
    },
    {
      key: "stock",
      header: "Stock",
      render: (product) => (
        <ProgressBar
          value={product.stock}
          max={maxStock}
          barClassName={STOCK_STATUS_STYLES[getStockStatus(product.stock)].barClassName}
        >
          <span className={product.stock === 0 ? "text-red-600 font-medium" : ""}>
            {product.stock}
          </span>
        </ProgressBar>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (product) => {
        const status = STOCK_STATUS_STYLES[getStockStatus(product.stock)];
        return <Badge className={status.badgeClassName}>{status.label}</Badge>;
      },
    },
    {
      key: "visibleToAi",
      header: "Visible to AI",
      render: (product) => (
        // Stop clicks/keys here so flipping the switch doesn't also select the row.
        <span
          className="inline-flex"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Toggle
            checked={product.visibleToAi}
            label={`Show ${product.name} to AI`}
            onChange={(visible) => onToggleVisibleToAi(product.id, visible)}
          />
        </span>
      ),
    },
  ];
}
