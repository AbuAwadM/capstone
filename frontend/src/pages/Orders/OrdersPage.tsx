import { useState } from "react";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { ORDER_PARAM } from "@/routes/paths";
import TabularPageLayout, {
  EmptySidePanel,
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import dummyOrders from "@/data/dummyOrders.json";
import dummyCustomers from "@/data/dummyCustomers.json";
import type { Customer } from "@/types/customer";
import type { Order } from "@/types/order";
import Badge from "@/components/ui/Badge";
import OptionBadge from "@/components/ui/OptionBadge";
import { formatDate, formatPrice } from "@/utils/format";
import {
  EMPTY_FILTERS,
  OVERDUE_BADGE_CLASS_NAME,
  PAYMENT_OPTIONS,
  SOURCE_OPTIONS,
  STATUS_FILTER_OPTIONS,
  STATUS_OPTIONS,
} from "./constants";
import OrderSidePanel from "./Components/OrderSidePanel";
import { filterOrders, isAwaitingPayment, isOpen, isOverdue } from "./utils";

// Placeholder data — replace with the response from the FastAPI endpoint.
// Newest first, the order the admin works through them.
const INITIAL_ORDERS = (dummyOrders as Order[]).toSorted((a, b) =>
  b.placedAt.localeCompare(a.placedAt),
);

// Placeholder data — replace with the customers endpoint. Keyed by id for the side panel lookup.
const CUSTOMERS_BY_ID = new Map(
  (dummyCustomers as Customer[]).map((customer) => [customer.id, customer]),
);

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
        <OptionBadge options={STATUS_OPTIONS} value={order.status} />
        {isOverdue(order) && (
          <Badge className={OVERDUE_BADGE_CLASS_NAME}>Overdue</Badge>
        )}
      </span>
    ),
  },
  {
    key: "payment",
    header: "Payment",
    render: (order) => (
      <OptionBadge options={PAYMENT_OPTIONS} value={order.payment} />
    ),
  },
  {
    key: "source",
    header: "Source",
    render: (order) => (
      <OptionBadge options={SOURCE_OPTIONS} value={order.source} />
    ),
  },
];

function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // The selected order lives in the URL (?order=ORD-1001), so other pages can link
  // straight to it and a refresh keeps it open.
  const [selectedOrderId, setSelectedOrderId] =
    useSearchParamState(ORDER_PARAM);

  const visibleOrders = filterOrders(orders, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedOrder =
    orders.find((order) => order.id === selectedOrderId) ?? null;

  // TODO: send to the FastAPI endpoint; for now it only updates the page.
  function handleDeliveryDateChange(orderId: string, date: string | null) {
    setOrders((current) =>
      current.map((order) =>
        order.id === orderId ? { ...order, expectedDelivery: date } : order,
      ),
    );
  }

  // Numbers the admin acts on, not totals of finished orders.
  const stats = [
    { label: "Open", value: orders.filter(isOpen).length },
    {
      label: "Pending",
      value: orders.filter((o) => o.status === "pending").length,
    },
    {
      label: "Awaiting payment",
      value: orders.filter(isAwaitingPayment).length,
    },
    { label: "Overdue", value: orders.filter(isOverdue).length },
  ];

  return (
    <TabularPageLayout
      topic="Orders"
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
        {
          key: "source",
          placeholder: "Filter by source",
          options: SOURCE_OPTIONS,
        },
      ]}
      filterValues={filters}
      onFiltersChange={setFilters}
      // Remount per order so the form starts from that order's values.
      aside={
        selectedOrder ? (
          <OrderSidePanel
            key={selectedOrder.id}
            order={selectedOrder}
            customer={CUSTOMERS_BY_ID.get(selectedOrder.customerId) ?? null}
            onDeliveryDateChange={handleDeliveryDateChange}
          />
        ) : (
          <EmptySidePanel message="Select an order to see its items and delivery." />
        )
      }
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
