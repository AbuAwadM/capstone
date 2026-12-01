import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { Product, ProductStatus } from "@/types/product";

// At or below this many units, a product counts as low stock.
const LOW_STOCK_THRESHOLD = 25;

export function getStockStatus(stock: number): ProductStatus {
  if (stock === 0) return "out-of-stock";
  if (stock <= LOW_STOCK_THRESHOLD) return "low-stock";
  return "active";
}

// An empty string means "no filter" — it's the value of each control's placeholder.
export const EMPTY_FILTERS: FilterValues = {
  query: "",
  category: "",
  availability: "",
  aiVisibility: "",
};

export function filterProducts(
  products: Product[],
  { query = "", category = "", availability = "", aiVisibility = "" }: FilterValues,
): Product[] {
  const search = query.trim().toLowerCase();

  return products.filter((product) => {
    const matchesQuery =
      !search ||
      product.name.toLowerCase().includes(search) ||
      (product.sku?.toLowerCase().includes(search) ?? false);
    const matchesCategory = !category || product.category === category;
    // The availability options use the same values as the stock status.
    const matchesAvailability =
      !availability || getStockStatus(product.stock) === availability;
    const matchesAiVisibility =
      !aiVisibility || product.visibleToAi === (aiVisibility === "visible");

    return matchesQuery && matchesCategory && matchesAvailability && matchesAiVisibility;
  });
}
