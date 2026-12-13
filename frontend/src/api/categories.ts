// Types mirror backend/modules/products/schemas.py; routes are in categories_router.py.

import { throwIfFailed } from "./products";
import { apiFetch } from "./client";

/** A category and how many products are in it (CategoryWithCount). */
export interface CategoryWithCount {
  id: number;
  name: string;
  product_count: number;
}

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/categories";

async function sendJson<T>(url: string, method: string, body: unknown): Promise<T> {
  const response = await apiFetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await throwIfFailed(response);
  return response.json() as Promise<T>;
}

/** Every category, A to Z, including ones with no products yet. */
export async function fetchCategories(signal?: AbortSignal): Promise<CategoryWithCount[]> {
  const response = await apiFetch(BASE_URL, { signal });
  await throwIfFailed(response);
  return response.json() as Promise<CategoryWithCount[]>;
}

export function createCategory(name: string) {
  return sendJson<CategoryWithCount>(BASE_URL, "POST", { name });
}

export function renameCategory(id: number, name: string) {
  return sendJson<CategoryWithCount>(`${BASE_URL}/${id}`, "PATCH", { name });
}

/** Refused (409) while the category still has products. */
export async function deleteCategory(id: number): Promise<void> {
  const response = await apiFetch(`${BASE_URL}/${id}`, { method: "DELETE" });
  await throwIfFailed(response);
}
