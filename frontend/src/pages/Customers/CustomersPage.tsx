import { useState } from "react";
import TabularPageLayout, {
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import EmptySidePanel from "@/components/layout/TabularPageLayout/EmptySidePanel";
import Avatar from "@/components/ui/Avatar";
import type { DropDownOption } from "@/components/ui/DropDown";
import PlatformBadge from "@/components/ui/PlatformBadge";
import CustomerProfile from "@/components/customer/CustomerProfile";
import {
  CUSTOMERS,
  ORDERS_BY_CUSTOMER,
  groupByCustomer,
} from "@/components/customer/customerData";
import { PLATFORM_OPTIONS } from "@/constants/platforms";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { CUSTOMER_PARAM } from "@/routes/paths";
import type { Customer } from "@/types/customer";
import { formatDate, formatPrice, formatRelativeTime } from "@/utils/format";
import { matchesSearch } from "@/utils/search";
import { MOCK_CONVERSATIONS } from "@/data/mocks";

// Placeholder data — replace with per-customer requests when the panel opens.
const CONVERSATIONS_BY_CUSTOMER = groupByCustomer(
  MOCK_CONVERSATIONS,
  (conversation) => conversation.customer.id,
  (conversation) => conversation.last_message_at,
);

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
    hideBelow: "md",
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
    className: "whitespace-nowrap",
  },
  {
    key: "lastContact",
    header: "Last contact",
    render: (customer) =>
      customer.lastContactAt ? formatRelativeTime(customer.lastContactAt) : "—",
    className: "whitespace-nowrap",
    hideBelow: "lg",
  },
  {
    key: "customerSince",
    header: "Customer since",
    render: (customer) => formatDate(customer.createdAt),
    className: "whitespace-nowrap",
    hideBelow: "xl",
  },
];

function stripSpaces(text: string): string {
  return text.replace(/\s/g, "");
}

function filterCustomers(
  customers: Customer[],
  { query = "", channel = "", hasOrders = "" }: FilterValues,
): Customer[] {
  return customers.filter(
    (customer) =>
      // Phones are stored as "+962 79 123 4567"; ignore spaces so "79123" and "79 123" both match.
      (matchesSearch(query, customer.name) ||
        matchesSearch(stripSpaces(query), customer.phone && stripSpaces(customer.phone))) &&
      (!channel || customer.channels.includes(channel as Customer["channels"][number])) &&
      (!hasOrders || customer.ordersCount > 0 === (hasOrders === "yes")),
  );
}

function CustomersPage() {
  const [customers] = useState<Customer[]>(CUSTOMERS);
  const [filters, setFilters] = useState<FilterValues>({});
  // The selection lives in the URL (?customer=3), so other pages can link here and Back keeps it.
  const [selectedCustomerId, setSelectedCustomerId] = useSearchParamState(CUSTOMER_PARAM);
  // Fixed when the page opens, so "New this week" doesn't change on every re-render.
  const [weekAgo] = useState(() => Date.now() - WEEK_IN_MS);

  const visibleCustomers = filterCustomers(customers, filters);
  // Kept even when filters hide the row.
  const selectedCustomer =
    customers.find((customer) => String(customer.id) === selectedCustomerId) ?? null;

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
      searchPlaceholder="Search name or phone..."
      stats={stats}
      filters={[
        { key: "channel", placeholder: "Filter by channel", options: PLATFORM_OPTIONS },
        { key: "hasOrders", placeholder: "Filter by orders", options: HAS_ORDERS_OPTIONS },
      ]}
      filterValues={filters}
      onFiltersChange={setFilters}
      aside={
        selectedCustomer ? (
          <CustomerProfile
            customer={selectedCustomer}
            orders={ORDERS_BY_CUSTOMER.get(selectedCustomer.id) ?? []}
            conversations={CONVERSATIONS_BY_CUSTOMER.get(selectedCustomer.id) ?? []}
          />
        ) : selectedCustomerId ? (
          // A stale or mistyped link: say so instead of showing the "select a customer" hint.
          <EmptySidePanel message="Customer not found. It may have been removed." />
        ) : null
      }
      emptyAsideMessage="Select a customer to see their orders and conversations."
      onAsideClose={() => setSelectedCustomerId(null)}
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
