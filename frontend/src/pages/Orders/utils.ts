import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { Order, OrderStatus } from "@/types/order";
import { OVERDUE_FILTER_VALUE } from "./constants";

// Orders that are still on their way to the customer.
const OPEN_STATUSES: OrderStatus[] = ["pending", "processing", "shipped"];

export function isOpen(order: Order): boolean {
  return OPEN_STATUSES.includes(order.status);
}

/** Cash on delivery: shipped or delivered, but the cash hasn't been collected yet. */
export function isAwaitingPayment(order: Order): boolean {
  return (
    (order.status === "shipped" || order.status === "delivered") &&
    order.payment === "unpaid"
  );
}

// Today's date as "YYYY-MM-DD" in the admin's time zone, to compare with expectedDelivery.
function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Still open, and the expected delivery date has passed. */
export function isOverdue(order: Order): boolean {
  return (
    isOpen(order) &&
    order.expectedDelivery !== null &&
    order.expectedDelivery < todayIsoDate()
  );
}

export function filterOrders(
  orders: Order[],
  { query = "", status = "", payment = "" }: FilterValues,
): Order[] {
  const search = query.trim().toLowerCase();

  return orders.filter(
    (order) =>
      (!search ||
        order.id.toLowerCase().includes(search) ||
        order.customerName.toLowerCase().includes(search)) &&
      // "Overdue" isn't a status of its own, so it's checked separately.
      (!status ||
        (status === OVERDUE_FILTER_VALUE ? isOverdue(order) : order.status === status)) &&
      (!payment || order.payment === payment),
  );
}
