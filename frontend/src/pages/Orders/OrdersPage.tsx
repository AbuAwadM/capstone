import { useEffect, useState } from "react";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { ORDER_PARAM } from "@/routes/paths";
import TabularPageLayout, {
  EmptySidePanel,
  Table,
  type Column,
  type FilterValues,
} from "@/components/layout/TabularPageLayout/TabularPageLayout";
import { fetchOrders } from "@/api/orders";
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

const COLUMNS: Column<Order>[] = [
  {
    key: "id",
    header: "Order #",
    render: (order) => (
      <span className="font-medium text-gray-900">#{order.id}</span>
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
  // Newest first (the backend's order), the order the admin works through them.
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  // The selected order lives in the URL (?order=12), so other pages can link
  // straight to it and a refresh keeps it open.
  const [selectedOrderId, setSelectedOrderId] =
    useSearchParamState(ORDER_PARAM);

  // GET /api/orders once on load. Aborting on unmount stops a late response from
  // updating a page that's gone (and StrictMode's double run).
  useEffect(() => {
    const controller = new AbortController();
    fetchOrders({ signal: controller.signal })
      .then((data) => {
        setOrders(data);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Could not load orders");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const visibleOrders = filterOrders(orders, filters);
  // Kept even when filters hide the row, so unsaved edits in the panel aren't lost.
  const selectedOrder =
    orders.find((order) => order.id === selectedOrderId) ?? null;

  // Swap in the order as the backend saved it.
  function handleUpdated(saved: Order) {
    setOrders((current) =>
      current.map((order) => (order.id === saved.id ? saved : order)),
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
            onUpdated={handleUpdated}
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
          isLoading
            ? "Loading orders…"
            : loadError
              ? `Could not load orders: ${loadError}`
              : orders.length === 0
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
