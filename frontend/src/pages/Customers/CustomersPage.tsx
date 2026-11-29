import { useState } from "react";
import TabularPageLayout, {
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import Badge from "@/components/ui/Badge";
import type { DropDownOption } from "@/components/ui/DropDown";
import { PLATFORM_OPTIONS, PLATFORMS } from "@/constants/platforms";
import dummyCustomers from "@/data/dummyCustomers.json";
import type { Customer } from "@/types/customer";
import {
  formatDate,
  formatPrice,
  formatRelativeTime,
  initialsAvatar,
} from "@/utils/format";

// Placeholder data — replace with the response from the FastAPI endpoint.
const INITIAL_CUSTOMERS = dummyCustomers as Customer[];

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
        <img
          src={customer.profilePictureUrl ?? initialsAvatar(customer.name)}
          alt=""
          className="object-cover w-8 h-8 bg-gray-300 rounded-full shrink-0"
        />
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
          <Badge key={platform} className={PLATFORMS[platform].badgeClassName}>
            {PLATFORMS[platform].label}
          </Badge>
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

  const visibleCustomers = filterCustomers(customers, filters);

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
