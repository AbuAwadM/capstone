// Not stored — worked out from `stock` (see getStockStatus).
export type ProductStatus = "active" | "low-stock" | "out-of-stock";

export type Product = {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  stock: number;
  visibleToAi: boolean;
  category: string;
  imageUrl: string | null;
  /** What the AI assistant should know when answering customers about it. */
  aiDescription?: string;
};
