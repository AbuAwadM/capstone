// Types mirror backend/modules/products/schemas.py.

// Not stored: the backend works it out from stock_quantity and the low-stock threshold.
export type StockStatus = "active" | "low-stock" | "out-of-stock";

export interface CategoryOut {
  id: number;
  name: string;
}

/** One row in the products table, as GET /api/products returns it (ProductOut). */
export interface ProductOut {
  id: number;
  sku: string | null;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category: CategoryOut;
  visible_to_ai: boolean;
  stock_quantity: number;
  status: StockStatus;
  created_at: string; // ISO date
  updated_at: string; // ISO date
}

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/products";

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export function fetchProducts(signal?: AbortSignal) {
  return getJson<ProductOut[]>(BASE_URL, signal);
}

export function fetchProduct(id: number, signal?: AbortSignal) {
  return getJson<ProductOut>(`${BASE_URL}/${id}`, signal);
}