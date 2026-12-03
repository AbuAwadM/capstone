import type { FilterValues } from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { Order, OrderStatus } from "@/types/order";
import { ORDER_STEPS, OVERDUE_FILTER_VALUE } from "@/constants/orders";
import { matchesSearch } from "@/utils/search";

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
export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Cancelled or returned and never paid: no cash was ever due, so "Unpaid" would
 * wrongly read as money owed. The payment is shown as "—" instead.
 */
export function isPaymentNotApplicable(order: Order): boolean {
  return (
    (order.status === "cancelled" || order.status === "returned") &&
    order.payment === "unpaid"
  );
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
  { query = "", status = "", payment = "", source = "" }: FilterValues,
): Order[] {
  return orders.filter(
    (order) =>
      matchesSearch(query, order.id, order.customerName) &&
      // "Overdue" isn't a status of its own, so it's checked separately.
      (!status ||
        (status === OVERDUE_FILTER_VALUE ? isOverdue(order) : order.status === status)) &&
      // Orders showing "—" (no payment was ever due) match no payment filter.
      (!payment || (order.payment === payment && !isPaymentNotApplicable(order))) &&
      (!source || order.source === source),
  );
}

export type StepState = "done" | "current" | "upcoming" | "failed";

export interface OrderStep {
  status: OrderStatus;
  state: StepState;
}

/**
 * Where the order is on its path. A returned order shipped and then failed at
 * delivery; a cancelled one stopped before shipping, at a step we don't record,
 * so every step is shown as failed.
 */
export function getOrderSteps(status: OrderStatus): OrderStep[] {
  if (status === "cancelled") {
    return ORDER_STEPS.map((step) => ({ status: step, state: "failed" }));
  }
  if (status === "returned") {
    return ORDER_STEPS.map((step) => ({
      status: step,
      state: step === "delivered" ? "failed" : "done",
    }));
  }

  const currentIndex = ORDER_STEPS.indexOf(status);
  return ORDER_STEPS.map((step, index) => ({
    status: step,
    state:
      index < currentIndex
        ? "done"
        : index === currentIndex
          ? // Delivered is the last step, so reaching it means it's done.
            step === "delivered" ? "done" : "current"
          : "upcoming",
  }));
}
