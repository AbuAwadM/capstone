// Types mirror backend/modules/orders/schemas.py.
import type { CustomerSummary, Platform } from "@/api/conversations";
import { throwIfFailed } from "@/api/products";
import { apiFetch } from "@/api/client";
import type { Order, OrderSource, OrderStatus, PaymentStatus } from "@/types/order";

export interface OrderItemOut {
  id: number;
  product_id: number | null; // null once the product has been deleted
  name: string;
  image_url: string | null;
  price: number; // unit price at the time of the order
  quantity: number;
}

/** One order as GET /api/orders returns it (OrderOut). */
export interface OrderOut {
  id: number;
  customer: CustomerSummary;
  status: OrderStatus;
  payment_status: PaymentStatus;
  source: OrderSource;
  channel: Platform;
  recipient_name: string;
  phone: string;
  city: string;
  address_details: string;
  expected_delivery: string | null; // ISO date, e.g. "2026-11-24"
  delivery_fee: number;
  total_amount: number;
  order_items: OrderItemOut[];
  created_at: string; // ISO date-time
  updated_at: string; // ISO date-time
}

/** Body of PATCH /api/orders/{id} (OrderUpdate): only the fields that changed. */
export type OrderUpdate = Partial<
  Pick<
    OrderOut,
    "status" | "expected_delivery" | "recipient_name" | "phone" | "city" | "address_details"
  >
>;

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/orders";

/** The backend's order (snake_case) in the shape the pages use. */
export function toOrder(order: OrderOut): Order {
  return {
    id: String(order.id),
    customerId: order.customer.id,
    customerName: order.customer.name,
    customerPictureUrl: order.customer.profile_picture_url,
    placedAt: order.created_at,
    expectedDelivery: order.expected_delivery,
    items: order.order_items.reduce((sum, line) => sum + line.quantity, 0),
    total: order.total_amount,
    lineItems: order.order_items.map((line) => ({
      id: line.id,
      productId: line.product_id,
      name: line.name,
      imageUrl: line.image_url,
      unitPrice: line.price,
      quantity: line.quantity,
    })),
    deliveryFee: order.delivery_fee,
    shippingAddress: {
      recipientName: order.recipient_name,
      phone: order.phone,
      city: order.city,
      details: order.address_details,
    },
    status: order.status,
    payment: order.payment_status,
    source: order.source,
    channel: order.channel,
  };
}

/** All orders, newest first. Pass a customer id for just that customer's orders. */
export async function fetchOrders(
  options: { customerId?: number; signal?: AbortSignal } = {},
): Promise<Order[]> {
  const query =
    options.customerId === undefined ? "" : `?customer_id=${options.customerId}`;
  const response = await apiFetch(`${BASE_URL}${query}`, { signal: options.signal });
  await throwIfFailed(response);
  return ((await response.json()) as OrderOut[]).map(toOrder);
}

export async function updateOrder(id: string, changes: OrderUpdate): Promise<Order> {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  await throwIfFailed(response);
  return toOrder((await response.json()) as OrderOut);
}
