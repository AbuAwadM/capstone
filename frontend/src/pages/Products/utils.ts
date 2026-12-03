import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { Product, ProductStatus } from "@/types/product";
import { matchesSearch } from "@/utils/search";
import { LOW_STOCK_THRESHOLD } from "./constants";

export function getStockStatus(stock: number): ProductStatus {
  // Below zero can happen if orders oversell; there's still nothing to ship.
  if (stock <= 0) return "out-of-stock";
  if (stock <= LOW_STOCK_THRESHOLD) return "low-stock";
  return "active";
}

export function filterProducts(
  products: Product[],
  { query = "", category = "", availability = "", aiVisibility = "" }: FilterValues,
): Product[] {
  return products.filter(
    (product) =>
      matchesSearch(query, product.name, product.sku) &&
      (!category || product.category === category) &&
      // The availability options use the same values as the stock status.
      (!availability || getStockStatus(product.stock) === availability) &&
      (!aiVisibility || product.visibleToAi === (aiVisibility === "visible")),
  );
}
