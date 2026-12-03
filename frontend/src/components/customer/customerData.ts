import { MOCK_CUSTOMERS, MOCK_ORDERS } from "@/data/mocks";

// Placeholder data shared by the Customers page and the Agent Console's info column —
// replace with GET /api/customers and per-customer order requests.
export const CUSTOMERS = MOCK_CUSTOMERS;

/** Groups items by customer id, newest first. */
export function groupByCustomer<T>(
  items: T[],
  getCustomerId: (item: T) => number,
  getDate: (item: T) => string,
): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  const newestFirst = items.toSorted((a, b) => getDate(b).localeCompare(getDate(a)));
  for (const item of newestFirst) {
    const id = getCustomerId(item);
    groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  return groups;
}

export const ORDERS_BY_CUSTOMER = groupByCustomer(
  MOCK_ORDERS,
  (order) => order.customerId,
  (order) => order.placedAt,
);
