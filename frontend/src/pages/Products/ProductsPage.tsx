=import { useEffect, useState } from "react";
import TabularPageLayout, {
  EmptySidePanel,
  NEW_ROW_ID,
  Table,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { Product } from "@/types/product";
import type { DropDownOption } from "@/components/ui/DropDown";
import { formatPrice } from "@/utils/format";
import ProductEditSidePanel from "./Components/ProductEditSidePanel";
import { getProductColumns } from "./columns";
import { AI_VISIBILITY_OPTIONS, AVAILABILITY_OPTIONS } from "./constants";
import { EMPTY_FILTERS, filterProducts, getStockStatus } from "./utils";

import { fetchProducts, type ProductOut } from "@/api/products";

/** The backend's product (snake_case, nested category) in the shape this page uses. */
function toProduct(product: ProductOut): Product {
  return {
    id: String(product.id),
    name: product.name,
    sku: product.sku,
    price: product.price,
    stock: product.stock_quantity,
    visibleToAi: product.visible_to_ai,
    category: String(product.category.id),
    imageUrl: product.image_url,
  };
}

/** One option per category the products are in, sorted by name. */
function toCategoryOptions(products: ProductOut[]): DropDownOption[] {
  const byId = new Map(
    products.map((p) => [String(p.category.id), p.category.name]),
  );
  return [...byId]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  // The categories the products are in: for the filter, the Category column and the form.
  const [categoryOptions, setCategoryOptions] = useState<DropDownOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // null: nothing selected. NEW_ROW_ID: the panel shows the "New Product" form.
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null,
  );

  // GET /api/products once on load. Aborting on unmount stops a late
  // response from updating a page that's gone (and StrictMode's double run).
  useEffect(() => {
    const controller = new AbortController();
    fetchProducts(controller.signal)
      .then((data) => {
        setProducts(data.map(toProduct));
        setCategoryOptions(toCategoryOptions(data));
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error ? error.message : "Could not load products",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const visibleProducts = filterProducts(products, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedProduct =
    products.find((product) => product.id === selectedProductId) ?? null;
  const maxStock = Math.max(0, ...products.map((product) => product.stock));

  function handleToggleVisibleToAi(id: string, visible: boolean) {
    // TODO: persist through the FastAPI endpoint.
    setProducts((current) =>
      current.map((product) =>
        product.id === id ? { ...product, visibleToAi: visible } : product,
      ),
    );
  }

  // Worked out from the products themselves, so they always match the table.
  const stats = [
    { label: "Total products", value: products.length },
    {
      label: "Items in inventory",
      value: products
        .reduce((sum, p) => sum + p.stock, 0)
        .toLocaleString("en-US"),
    },
    {
      label: "Inventory value",
      value: formatPrice(
        products.reduce((sum, p) => sum + p.price * p.stock, 0),
      ),
    },
    {
      label: "Low / out of stock",
      value: products.filter((p) => getStockStatus(p.stock) !== "active")
        .length,
    },
  ];

  return (
    <TabularPageLayout
      topic="Products"
      onAdd={() => setSelectedProductId(NEW_ROW_ID)}
      showAddIcon={false}
      stats={stats}
      filters={[
        {
          key: "category",
          placeholder: "Filter by category",
          options: categoryOptions,
        },
        {
          key: "availability",
          placeholder: "Filter by availability",
          options: AVAILABILITY_OPTIONS,
        },
        {
          key: "aiVisibility",
          placeholder: "AI visibility",
          options: AI_VISIBILITY_OPTIONS,
        },
      ]}
      filterValues={filters}
      onFiltersChange={setFilters}
      // Remount per product so the form starts from that product's values.
      aside={
        selectedProduct || selectedProductId === NEW_ROW_ID ? (
          <ProductEditSidePanel
            key={selectedProduct?.id ?? NEW_ROW_ID}
            product={selectedProduct}
            categoryOptions={categoryOptions}
          />
        ) : (
          <EmptySidePanel message="Select a product to see its details and stock, or add a new one." />
        )
      }
    >
      <Table
        columns={getProductColumns({
          maxStock,
          categoryOptions,
          onToggleVisibleToAi: handleToggleVisibleToAi,
        })}
        rows={visibleProducts}
        getRowId={(product) => product.id}
        emptyMessage={
          isLoading
            ? "Loading products…"
            : loadError
              ? `Could not load products: ${loadError}`
              : products.length === 0
                ? "No products yet."
                : "No products match your filters."
        }
        selectedRowId={selectedProductId}
        onRowClick={(product) => setSelectedProductId(product.id)}
      />
    </TabularPageLayout>
  );
}

export default ProductsPage;
