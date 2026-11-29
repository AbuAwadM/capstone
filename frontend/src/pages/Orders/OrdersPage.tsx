import { useState } from "react";
import TabularPageLayout, {
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import dummyOrders from "@/data/dummyOrders.json";
import type { Order } from "@/types/order";
import { EMPTY_FILTERS, PAYMENT_OPTIONS, STATUS_OPTIONS } from "./constants";

// Placeholder data — replace with the response from the FastAPI endpoint.
const INITIAL_ORDERS = dummyOrders as Order[];

// TODO: Should be global
const priceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const labelOf = (options: { value: string; label: string }[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;

const COLUMNS: Column<Order>[] = [
  {
    key: "id",
    header: "Order #",
    render: (order) => (
      <span className="font-medium text-gray-900">{order.id}</span>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    render: (order) => order.customerName,
  },
  { key: "date", header: "Date", render: (order) => order.date },
  { key: "items", header: "Items", render: (order) => order.items },
  {
    key: "total",
    header: "Total",
    render: (order) => priceFormatter.format(order.total),
  },
  {
    key: "status",
    header: "Status",
    render: (order) => labelOf(STATUS_OPTIONS, order.status),
  },
  {
    key: "payment",
    header: "Payment",
    render: (order) => labelOf(PAYMENT_OPTIONS, order.payment),
  },
];

function filterOrders(
  orders: Order[],
  { query = "", status = "", payment = "" }: FilterValues,
) {
  const search = query.trim().toLowerCase();

  return orders.filter(
    (order) =>
      (!search ||
        order.id.toLowerCase().includes(search) ||
        order.customerName.toLowerCase().includes(search)) &&
      (!status || order.status === status) &&
      (!payment || order.payment === payment),
  );
}

function OrdersPage() {
  const [orders] = useState<Order[]>(INITIAL_ORDERS);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const visibleOrders = filterOrders(orders, filters);

  const stats = [
    { label: "Total Orders", value: orders.length },
    {
      label: "Pending",
      value: orders.filter((o) => o.status === "pending").length,
    },
    {
      label: "Delivered",
      value: orders.filter((o) => o.status === "delivered").length,
    },
  ];

  return (
    <TabularPageLayout
      topic="Orders"
      onAdd={() => {
        // TODO: open the new-order form.
      }}
      stats={stats}
      filters={[
        {
          key: "status",
          placeholder: "Filter by status",
          options: STATUS_OPTIONS,
        },
        {
          key: "payment",
          placeholder: "Filter by payment",
          options: PAYMENT_OPTIONS,
        },
      ]}
      filterValues={filters}
      onFiltersChange={setFilters}
    >
      <Table
        columns={COLUMNS}
        rows={visibleOrders}
        getRowId={(order) => order.id}
        emptyMessage={
          orders.length === 0
            ? "No orders yet."
            : "No orders match your filters."
        }
        selectedRowId={selectedOrderId}
        onRowClick={(order) => setSelectedOrderId(order.id)}
      />
    </TabularPageLayout>
  );
}

export default OrdersPage;
