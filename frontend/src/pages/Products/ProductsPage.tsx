import { useEffect, useState } from "react";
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

import { fetchCategories } from "@/api/categories";
import { fetchProducts, updateProduct, type ProductOut } from "@/api/products";

/** The backend's product (snake_case, nested category) in the shape this page uses. */
function toProduct(product: ProductOut): Product {
  return {
    id: String(product.id),
    name: product.name,
    sku: product.sku,
    description: product.description,
    price: product.price,
    stock: product.stock_quantity,
    visibleToAi: product.visible_to_ai,
    category: String(product.category.id),
    imageUrl: product.image_url,
  };
}

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  // Every category (empty ones too): for the filter, the Category column and the form.
  const [categoryOptions, setCategoryOptions] = useState<DropDownOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // null: nothing selected. NEW_ROW_ID: the panel shows the "New Product" form.
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null,
  );

  // GET /api/products and /api/categories once on load. Aborting on unmount stops a late
  // response from updating a page that's gone (and StrictMode's double run).
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchProducts(controller.signal), fetchCategories(controller.signal)])
      .then(([productData, categories]) => {
        setProducts(productData.map(toProduct));
        setCategoryOptions(
          categories.map((c) => ({ value: String(c.id), label: c.name })),
        );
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

  // Show the new product at the top of the table and select it.
  function handleCreated(created: ProductOut) {
    const product = toProduct(created);
    setProducts((current) => [product, ...current]);
    setSelectedProductId(product.id);
  }

  // Drop the deleted product's row and close the side panel.
  function handleDeleted(id: string) {
    setProducts((current) => current.filter((product) => product.id !== id));
    setSelectedProductId(null);
  }

  // Swap in the product as the backend saved it.
  function handleUpdated(updated: ProductOut) {
    const saved = toProduct(updated);
    setProducts((current) =>
      current.map((product) => (product.id === saved.id ? saved : product)),
    );
  }

  function setVisibleToAi(id: string, visible: boolean) {
    setProducts((current) =>
      current.map((product) =>
        product.id === id ? { ...product, visibleToAi: visible } : product,
      ),
    );
  }

  // Flip the switch right away, then save; if saving fails, flip it back.
  async function handleToggleVisibleToAi(id: string, visible: boolean) {
    setVisibleToAi(id, visible);
    try {
      handleUpdated(await updateProduct(Number(id), { visible_to_ai: visible }));
    } catch (error) {
      setVisibleToAi(id, !visible);
      window.alert(
        `Could not save "Visible to AI": ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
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
            onCreated={handleCreated}
            onUpdated={handleUpdated}
            onDeleted={handleDeleted}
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
