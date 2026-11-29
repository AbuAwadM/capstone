export type OrderStatus = "pending" | "processing" | "shipped" | "delivered" | "cancelled";
export type PaymentStatus = "paid" | "unpaid" | "refunded";

export interface Order {
  id: string;
  customerName: string;
  date: string; // ISO date, e.g. "2026-11-20"
  items: number;
  total: number;
  status: OrderStatus;
  payment: PaymentStatus;
}
