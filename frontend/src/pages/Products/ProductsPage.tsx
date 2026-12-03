import type { Product } from "@/types/product";
import { useState } from "react";
import EmptySidePanel from "@/components/layout/TabularPageLayout/EmptySidePanel";
import TabularPageLayout, {
  NEW_ROW_ID,
  Table,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { PRODUCT_PARAM } from "@/routes/paths";
import { formatPrice } from "@/utils/format";
import ProductEditSidePanel from "./Components/ProductEditSidePanel";
import { getProductColumns } from "./columns";
import {
  AI_VISIBILITY_OPTIONS,
  AVAILABILITY_OPTIONS,
  CATEGORY_OPTIONS,
} from "./constants";
import { filterProducts, getStockStatus } from "./utils";
import { MOCK_PRODUCTS } from "@/data/mocks";

// Placeholder data — replace with the response from the FastAPI endpoint.
const INITIAL_PRODUCTS: Product[] = MOCK_PRODUCTS;

// Next id in the "p-001" style of the placeholder data.
// TODO: the server will assign the id when the product is created.
function nextProductId(products: Product[]): string {
  const highest = Math.max(0, ...products.map((p) => Number(p.id.replace(/\D/g, "")) || 0));
  return `p-${String(highest + 1).padStart(3, "0")}`;
}

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [filters, setFilters] = useState<FilterValues>({});
  // Lives in the URL (?product=p-001) so it can be linked to and survives a refresh.
  // null: nothing selected. NEW_ROW_ID: the panel shows the "New Product" form.
  const [selectedProductId, setSelectedProductId] = useSearchParamState(PRODUCT_PARAM);

  const visibleProducts = filterProducts(products, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;
  const maxStock = Math.max(0, ...products.map((product) => product.stock));

  function handleSave(product: Product) {
    const isNew = !products.some((p) => p.id === product.id);
    if (isNew) {
      const saved = { ...product, id: nextProductId(products) };
      setProducts((current) => [...current, saved]);
      setSelectedProductId(saved.id);
    } else {
      setProducts((current) => current.map((p) => (p.id === product.id ? product : p)));
    }
  }

  // TODO: DELETE through the FastAPI endpoint.
  function handleDelete(productId: string) {
    setProducts((current) => current.filter((p) => p.id !== productId));
    setSelectedProductId(null);
  }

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
      value: products.reduce((sum, p) => sum + p.stock, 0).toLocaleString("en-US"),
    },
    {
      label: "Inventory value",
      value: formatPrice(products.reduce((sum, p) => sum + p.price * p.stock, 0)),
    },
    {
      label: "Low / out of stock",
      value: products.filter((p) => getStockStatus(p.stock) !== "active").length,
    },
  ];

  return (
    <TabularPageLayout
      topic="Products"
      onAdd={() => setSelectedProductId(NEW_ROW_ID)}
      stats={stats}
      filters={[
        { key: "category", placeholder: "Filter by category", options: CATEGORY_OPTIONS },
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
            products={products}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        ) : selectedProductId ? (
          // A stale or mistyped link.
          <EmptySidePanel message="This product wasn't found. It may have been deleted." />
        ) : null
      }
      emptyAsideMessage="Select a product to see its details and stock, or add a new one."
      onAsideClose={() => setSelectedProductId(null)}
    >
      <Table
        columns={getProductColumns({ maxStock, onToggleVisibleToAi: handleToggleVisibleToAi })}
        rows={visibleProducts}
        getRowId={(product) => product.id}
        emptyMessage={
          products.length === 0 ? "No products yet." : "No products match your filters."
        }
        selectedRowId={selectedProductId}
        onRowClick={(product) => setSelectedProductId(product.id)}
      />
    </TabularPageLayout>
  );
}

export default ProductsPage;
