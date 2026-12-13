import { useEffect, useState } from "react";
import TabularPageLayout, {
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import Avatar from "@/components/ui/Avatar";
import type { DropDownOption } from "@/components/ui/DropDown";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { PLATFORM_OPTIONS } from "@/constants/platforms";
import type { Conversation } from "@/api/conversations";
import { fetchOrders } from "@/api/orders";
import dummyConversations from "@/data/dummyConversations.json";
import dummyCustomers from "@/data/dummyCustomers.json";
import type { Customer } from "@/types/customer";
import type { Order } from "@/types/order";
import { formatDate, formatPrice, formatRelativeTime } from "@/utils/format";
import CustomerSidePanel from "./Components/CustomerSidePanel";

// Placeholder data — replace with the response from the FastAPI endpoint.
const INITIAL_CUSTOMERS = dummyCustomers as Customer[];

/** Groups items by customer id, newest first, for the side panel. */
function groupByCustomer<T>(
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

// Placeholder data — replace with per-customer requests when the panel opens.
const CONVERSATIONS_BY_CUSTOMER = groupByCustomer(
  dummyConversations as Conversation[],
  (conversation) => conversation.customer.id,
  (conversation) => conversation.last_message_at,
);

// An empty string means "no filter" — it's the value of each control's placeholder.
const EMPTY_FILTERS: FilterValues = { query: "", channel: "", hasOrders: "" };

const HAS_ORDERS_OPTIONS: DropDownOption[] = [
  { value: "yes", label: "Has orders" },
  { value: "no", label: "No orders" },
];

const WEEK_IN_MS = 7 * 24 * 60 * 60 * 1000;

const COLUMNS: Column<Customer>[] = [
  {
    key: "customer",
    header: "Customer",
    render: (customer) => (
      <div className="flex items-center gap-3">
        <Avatar name={customer.name} src={customer.profilePictureUrl} />
        <span className="font-medium text-gray-900 whitespace-nowrap">{customer.name}</span>
      </div>
    ),
  },
  {
    key: "channels",
    header: "Channels",
    render: (customer) => (
      <span className="flex gap-1.5">
        {customer.channels.map((platform) => (
          <PlatformBadge key={platform} platform={platform} />
        ))}
      </span>
    ),
  },
  { key: "orders", header: "Orders", render: (customer) => customer.ordersCount },
  {
    key: "totalSpent",
    header: "Total spent",
    render: (customer) => formatPrice(customer.totalSpent),
  },
  {
    key: "lastContact",
    header: "Last contact",
    render: (customer) =>
      customer.lastContactAt ? formatRelativeTime(customer.lastContactAt) : "—",
    className: "whitespace-nowrap",
  },
  {
    key: "customerSince",
    header: "Customer since",
    render: (customer) => formatDate(customer.createdAt),
    className: "whitespace-nowrap",
  },
];

function filterCustomers(
  customers: Customer[],
  { query = "", channel = "", hasOrders = "" }: FilterValues,
): Customer[] {
  const search = query.trim().toLowerCase();

  return customers.filter(
    (customer) =>
      (!search || customer.name.toLowerCase().includes(search)) &&
      (!channel || customer.channels.includes(channel as Customer["channels"][number])) &&
      (!hasOrders || customer.ordersCount > 0 === (hasOrders === "yes")),
  );
}

function CustomersPage() {
  const [customers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  // Fixed when the page opens, so "New this week" doesn't change on every re-render.
  const [weekAgo] = useState(() => Date.now() - WEEK_IN_MS);

  // The selected customer's orders, from GET /api/orders?customer_id=, tagged with
  // whose they are so a previous customer's orders never show for the next one.
  const [customerOrders, setCustomerOrders] = useState<{
    customerId: number;
    orders: Order[];
  } | null>(null);

  const visibleCustomers = filterCustomers(customers, filters);
  // Kept even when filters hide the row.
  const selectedCustomer =
    customers.find((customer) => String(customer.id) === selectedCustomerId) ?? null;
  const selectedOrders =
    selectedCustomer && customerOrders?.customerId === selectedCustomer.id
      ? customerOrders.orders
      : [];

  useEffect(() => {
    if (!selectedCustomerId) return;
    const customerId = Number(selectedCustomerId);
    const controller = new AbortController();
    fetchOrders({ customerId, signal: controller.signal })
      .then((orders) => setCustomerOrders({ customerId, orders }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error("Could not load the customer's orders", error);
      });
    return () => controller.abort();
  }, [selectedCustomerId]);

  const stats = [
    { label: "Total customers", value: customers.length },
    {
      label: "New this week",
      value: customers.filter((c) => new Date(c.createdAt).getTime() >= weekAgo).length,
    },
    {
      label: "With open orders",
      value: customers.filter((c) => c.openOrdersCount > 0).length,
    },
  ];

  // No Add button: customers are created when they first message the shop.
  return (
    <TabularPageLayout
      topic="Customers"
      stats={stats}
      filters={[
        { key: "channel", placeholder: "Filter by channel", options: PLATFORM_OPTIONS },
        { key: "hasOrders", placeholder: "Filter by orders", options: HAS_ORDERS_OPTIONS },
      ]}
      filterValues={filters}
      onFiltersChange={setFilters}
      aside={
        <CustomerSidePanel
          customer={selectedCustomer}
          orders={selectedOrders}
          conversations={
            selectedCustomer
              ? (CONVERSATIONS_BY_CUSTOMER.get(selectedCustomer.id) ?? [])
              : []
          }
        />
      }
    >
      <Table
        columns={COLUMNS}
        rows={visibleCustomers}
        getRowId={(customer) => String(customer.id)}
        emptyMessage={
          customers.length === 0
            ? "No customers yet. They appear here when they first message the shop."
            : "No customers match your filters."
        }
        selectedRowId={selectedCustomerId}
        onRowClick={(customer) => setSelectedCustomerId(String(customer.id))}
      />
    </TabularPageLayout>
  );
}

export default CustomersPage;
