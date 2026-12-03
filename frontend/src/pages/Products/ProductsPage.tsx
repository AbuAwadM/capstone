import { useState } from "react";
import TabularPageLayout, {
  EmptySidePanel,
  NEW_ROW_ID,
  Table,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import dummyProducts from "@/data/dummyProducts.json";
import type { Product } from "@/types/product";
import { formatPrice } from "@/utils/format";
import ProductEditSidePanel from "./Components/ProductEditSidePanel";
import { getProductColumns } from "./columns";
import {
  AI_VISIBILITY_OPTIONS,
  AVAILABILITY_OPTIONS,
  CATEGORY_OPTIONS,
} from "./constants";
import { EMPTY_FILTERS, filterProducts, getStockStatus } from "./utils";

// Placeholder data — replace with the response from the FastAPI endpoint.
const INITIAL_PRODUCTS: Product[] = dummyProducts;

function ProductsPage() {
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // null: nothing selected. NEW_ROW_ID: the panel shows the "New Product" form.
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const visibleProducts = filterProducts(products, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;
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
      showAddIcon={false}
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
          <ProductEditSidePanel key={selectedProduct?.id ?? NEW_ROW_ID} product={selectedProduct} />
        ) : (
          <EmptySidePanel message="Select a product to see its details and stock, or add a new one." />
        )
      }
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
