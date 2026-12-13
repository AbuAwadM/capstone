export type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled" // stopped before it shipped
  | "returned"; // shipped, but the customer refused the delivery

// Cash on delivery: an order stays unpaid until the cash is collected on delivery.
export type PaymentStatus = "paid" | "unpaid" | "refunded";

// Who placed the order: the AI agent chatting on a channel, or a human agent.
export type OrderSource = "ai" | "human";

import type { Platform } from "@/api/conversations";

// Name, image and price are copied when the order is placed, so later product edits don't change past receipts.
export interface OrderLineItem {
  id: number;
  productId: number | null; // null once the product has been deleted
  name: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
}

// The recipient can differ from the customer, e.g. a gift.
export interface ShippingAddress {
  recipientName: string;
  phone: string;
  city: string;
  details: string; // street, building, apartment, landmarks
}

export interface Order {
  id: string; // the backend's numeric id as text, as it appears in the URL (?order=12)
  customerId: number;
  customerName: string;
  customerPictureUrl: string | null;
  placedAt: string; // ISO date-time
  expectedDelivery: string | null; // ISO date, e.g. "2026-11-24"
  items: number; // sum of the line item quantities
  total: number; // line items + delivery fee
  lineItems: OrderLineItem[];
  deliveryFee: number;
  shippingAddress: ShippingAddress;
  status: OrderStatus;
  payment: PaymentStatus;
  source: OrderSource;
  channel: Platform; // the messaging channel the order was placed on
}
