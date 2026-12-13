// Types mirror backend/modules/customers/schemas.py.
import type { Platform } from "@/api/conversations";
import { throwIfFailed } from "@/api/products";
import type { Customer } from "@/types/customer";
import { apiFetch } from "./client";

/** One customer as GET /api/customers returns it (CustomerOut). */
export interface CustomerOut {
  id: number;
  name: string;
  profile_picture_url: string | null;
  created_at: string; // ISO date-time
  channels: Platform[];
  phone: string | null;
  city: string | null;
  orders_count: number;
  open_orders_count: number;
  total_spent: number;
  last_contact_at: string | null; // ISO date-time
}

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/customers";

function toCustomer(customer: CustomerOut): Customer {
  return {
    id: customer.id,
    name: customer.name,
    profilePictureUrl: customer.profile_picture_url,
    channels: customer.channels,
    phone: customer.phone,
    city: customer.city,
    ordersCount: customer.orders_count,
    openOrdersCount: customer.open_orders_count,
    totalSpent: customer.total_spent,
    lastContactAt: customer.last_contact_at,
    createdAt: customer.created_at,
  };
}

/** Every customer with their totals, most recently in touch first. */
export async function fetchCustomers(signal?: AbortSignal): Promise<Customer[]> {
  const response = await apiFetch(BASE_URL, { signal });
  await throwIfFailed(response);
  return ((await response.json()) as CustomerOut[]).map(toCustomer);
}
