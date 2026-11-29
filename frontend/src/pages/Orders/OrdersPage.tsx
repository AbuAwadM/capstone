import { useState } from "react";
import TabularPageLayout, {
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import dummyOrders from "@/data/dummyOrders.json";
import type { Order } from "@/types/order";
import Badge from "@/components/ui/Badge";
import { formatDate, formatPrice } from "@/utils/format";
import {
  EMPTY_FILTERS,
  OVERDUE_BADGE_CLASS_NAME,
  PAYMENT_OPTIONS,
  STATUS_FILTER_OPTIONS,
  STATUS_OPTIONS,
  type BadgeOption,
} from "./constants";
import { filterOrders, isAwaitingPayment, isOpen, isOverdue } from "./utils";

// Placeholder data — replace with the response from the FastAPI endpoint.
// Newest first, the order the admin works through them.
const INITIAL_ORDERS = (dummyOrders as Order[]).toSorted((a, b) =>
  b.placedAt.localeCompare(a.placedAt),
);

/** Renders `value` as a badge, using the label and colour from its option list. */
function renderBadge(options: BadgeOption[], value: string) {
  const option = options.find((o) => o.value === value);
  return (
    <Badge className={option?.badgeClassName}>{option?.label ?? value}</Badge>
  );
}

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
  {
    key: "placed",
    header: "Placed",
    render: (order) => formatDate(order.placedAt),
    className: "whitespace-nowrap",
  },
  { key: "items", header: "Items", render: (order) => order.items },
  {
    key: "total",
    header: "Total",
    render: (order) => formatPrice(order.total),
  },
  {
    key: "status",
    header: "Status",
    render: (order) => (
      <span className="flex flex-wrap items-center gap-1.5">
        {renderBadge(STATUS_OPTIONS, order.status)}
        {isOverdue(order) && (
          <Badge className={OVERDUE_BADGE_CLASS_NAME}>Overdue</Badge>
        )}
      </span>
    ),
  },
  {
    key: "payment",
    header: "Payment",
    render: (order) => renderBadge(PAYMENT_OPTIONS, order.payment),
  },
];

function OrdersPage() {
  const [orders] = useState<Order[]>(INITIAL_ORDERS);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const visibleOrders = filterOrders(orders, filters);

  // Numbers the admin acts on, not totals of finished orders.
  const stats = [
    { label: "Open", value: orders.filter(isOpen).length },
    {
      label: "Pending",
      value: orders.filter((o) => o.status === "pending").length,
    },
    { label: "Awaiting payment", value: orders.filter(isAwaitingPayment).length },
    { label: "Overdue", value: orders.filter(isOverdue).length },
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
          options: STATUS_FILTER_OPTIONS,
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
