export type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled" // stopped before it shipped
  | "returned"; // shipped, but the customer refused the delivery

// Cash on delivery: an order stays unpaid until the cash is collected on delivery.
export type PaymentStatus = "paid" | "unpaid" | "refunded";

export interface Order {
  id: string;
  customerId: number;
  customerName: string;
  placedAt: string; // ISO date-time
  expectedDelivery: string | null; // ISO date, e.g. "2026-11-24"
  items: number;
  total: number;
  status: OrderStatus;
  payment: PaymentStatus;
}
