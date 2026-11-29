import { Package } from "lucide-react";
import type { Product } from "@/types/product";
import { STOCK_STATUS_STYLES } from "../constants";
import { getStockStatus } from "../utils";

// Small pieces of the products table, kept apart from columns.tsx so fast refresh keeps working.

export function ProductThumbnail({ product }: { product: Product }) {
  return product.imageUrl ? (
    <img
      src={product.imageUrl}
      alt=""
      className="object-cover w-10 h-10 rounded-md shrink-0"
    />
  ) : (
    <div
      aria-hidden="true"
      className="flex items-center justify-center w-10 h-10 text-gray-400 bg-gray-100 rounded-md shrink-0"
    >
      <Package size={18} strokeWidth={1.5} />
    </div>
  );
}

export function StockBar({ stock, maxStock }: { stock: number; maxStock: number }) {
  const ratio = maxStock > 0 ? stock / maxStock : 0;
  const color = STOCK_STATUS_STYLES[getStockStatus(stock)].barClassName;

  return (
    <div className="flex items-center gap-3">
      {/* Decorative — the number beside it carries the value for screen readers. */}
      <div
        aria-hidden="true"
        className="w-24 h-2 overflow-hidden bg-gray-200 rounded-full"
      >
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span className={stock === 0 ? "text-red-600 font-medium" : ""}>
        {stock}
      </span>
    </div>
  );
}
