import { useState } from "react";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { ORDER_PARAM } from "@/routes/paths";
import EmptySidePanel from "@/components/layout/TabularPageLayout/EmptySidePanel";
import TabularPageLayout, {
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import type { Order } from "@/types/order";
import Badge from "@/components/ui/Badge";
import OptionBadge from "@/components/ui/OptionBadge";
import { formatDate, formatPrice } from "@/utils/format";
import {
  OVERDUE_BADGE_CLASS_NAME,
  PAYMENT_OPTIONS,
  SOURCE_OPTIONS,
  STATUS_FILTER_OPTIONS,
  STATUS_OPTIONS,
} from "@/constants/orders";
import OrderSidePanel from "./Components/OrderSidePanel";
import PaymentBadge from "./Components/PaymentBadge";
import { filterOrders, isAwaitingPayment, isOpen, isOverdue } from "./utils";
import { MOCK_CUSTOMERS, MOCK_ORDERS } from "@/data/mocks";

// Placeholder data — replace with the response from the FastAPI endpoint.
// Newest first, the order the admin works through them.
const INITIAL_ORDERS = MOCK_ORDERS.toSorted((a, b) =>
  b.placedAt.localeCompare(a.placedAt),
);

// Placeholder data — replace with the customers endpoint. Keyed by id for the side panel lookup.
const CUSTOMERS_BY_ID = new Map(
  MOCK_CUSTOMERS.map((customer) => [customer.id, customer]),
);

const COLUMNS: Column<Order>[] = [
  {
    key: "id",
    header: "Order #",
    render: (order) => (
      <div className="flex flex-col">
        <span className="font-medium text-gray-900 whitespace-nowrap">{order.id}</span>
        {/* Phones drop the Customer column, so the name moves under the order number. */}
        <span className="text-xs text-gray-500 sm:hidden">{order.customerName}</span>
      </div>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    render: (order) => order.customerName,
    hideBelow: "sm",
  },
  {
    key: "placed",
    header: "Placed",
    render: (order) => formatDate(order.placedAt),
    className: "whitespace-nowrap",
    hideBelow: "lg",
  },
  // Items and Source are also in the side panel, which takes a third of the width from xl,
  // so they only get a column on very wide screens (hideBelow stops at xl).
  {
    key: "items",
    header: "Items",
    render: (order) => order.items,
    hideBelow: "2xl",
  },
  {
    key: "total",
    header: "Total",
    render: (order) => formatPrice(order.total),
    className: "whitespace-nowrap tabular-nums",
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
    render: (order) => <PaymentBadge order={order} />,
    hideBelow: "md",
  },
  {
    key: "source",
    header: "Source",
    render: (order) => (
      <OptionBadge options={SOURCE_OPTIONS} value={order.source} />
    ),
    hideBelow: "2xl",
    className: "whitespace-nowrap",
  },
];

function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [filters, setFilters] = useState<FilterValues>({});
  // The selected order lives in the URL (?order=ORD-1001), so other pages can link
  // straight to it and a refresh keeps it open.
  const [selectedOrderId, setSelectedOrderId] =
    useSearchParamState(ORDER_PARAM);

  const visibleOrders = filterOrders(orders, filters);
  // Looked up in all orders, so the panel stays open even when the filters hide its row.
  const selectedOrder =
    orders.find((order) => order.id === selectedOrderId) ?? null;

  // TODO: send to the FastAPI endpoint; for now it only updates the page.
  function handleDeliveryDateChange(orderId: string, date: string) {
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
      // Remount per order so the delivery date box starts from that order's date.
      aside={
        selectedOrder ? (
          <OrderSidePanel
            key={selectedOrder.id}
            order={selectedOrder}
            customer={CUSTOMERS_BY_ID.get(selectedOrder.customerId) ?? null}
            onDeliveryDateChange={handleDeliveryDateChange}
          />
        ) : selectedOrderId ? (
          // A stale or mistyped link, e.g. /orders?order=ORD-9999.
          <EmptySidePanel message={`Order ${selectedOrderId} wasn't found.`} />
        ) : null
      }
      emptyAsideMessage="Select an order to see its items and delivery."
      onAsideClose={() => setSelectedOrderId(null)}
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
