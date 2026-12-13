// Types mirror backend/modules/products/schemas.py.
import { apiFetch } from "./client";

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

/** Body of POST /api/products (ProductCreate). The status isn't sent: the server works it out. */
export interface ProductCreate {
  sku: string | null;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category_id: number;
  visible_to_ai: boolean;
  stock_quantity: number;
}

/** Body of PATCH /api/products/{id} (ProductUpdate): only the fields that changed. */
export type ProductUpdate = Partial<ProductCreate>;

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/products";

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

/** Throws with the backend's message (FastAPI's `detail`) when there is one. */
export async function throwIfFailed(response: Response): Promise<void> {
  if (response.ok) return;
  const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  throw new Error(
    typeof body?.detail === "string"
      ? body.detail
      : `Request failed: ${response.status} ${response.statusText}`,
  );
}

export function fetchProducts(signal?: AbortSignal) {
  return getJson<ProductOut[]>(BASE_URL, signal);
}

export function fetchProduct(id: number, signal?: AbortSignal) {
  return getJson<ProductOut>(`${BASE_URL}/${id}`, signal);
}

export async function createProduct(body: ProductCreate): Promise<ProductOut> {
  const response = await apiFetch(BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await throwIfFailed(response);
  return response.json() as Promise<ProductOut>;
}

export async function updateProduct(
  id: number,
  changes: ProductUpdate,
): Promise<ProductOut> {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  await throwIfFailed(response);
  return response.json() as Promise<ProductOut>;
}

/** The backend answers 204 with no body, so there's nothing to return. */
export async function deleteProduct(id: number): Promise<void> {
  const response = await apiFetch(`${BASE_URL}/${id}`, { method: "DELETE" });
  await throwIfFailed(response);
}

/** What the backend accepts for a product image (see MAX_IMAGE_BYTES in the products router). */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Upload or replace the product's image. Returns the product with its new image_url. */
export async function uploadProductImage(id: number, file: File): Promise<ProductOut> {
  const body = new FormData();
  body.append("file", file);
  // No Content-Type header: the browser sets it, with the multipart boundary.
  const response = await apiFetch(`${BASE_URL}/${id}/image`, { method: "PUT", body });
  await throwIfFailed(response);
  return response.json() as Promise<ProductOut>;
}

/** Remove the product's image. Returns the product with image_url cleared. */
export async function deleteProductImage(id: number): Promise<ProductOut> {
  const response = await apiFetch(`${BASE_URL}/${id}/image`, { method: "DELETE" });
  await throwIfFailed(response);
  return response.json() as Promise<ProductOut>;
}
