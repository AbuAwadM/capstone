import type { Customer } from "@/types/customer";
import type { Order } from "@/types/order";
import OptionBadge from "@/components/ui/OptionBadge";
import InboxItem from "@/pages/AgentConsole/Inbox/InboxItem";
import { formatRelativeTime, initialsAvatar } from "@/utils/format";
import { SOURCE_OPTIONS, STATUS_OPTIONS } from "../constants";
import { isOpen } from "../utils";
import OrderProgress from "./OrderProgress";
import OrderReceipt from "./OrderReceipt";
import OrderDeliveryCard from "./OrderDeliveryCard";

interface OrderSidePanelProps {
  // null = creating a new order.
  order: Order | null;
  // The order's customer; null if they aren't loaded (the order's own name is shown instead).
  customer: Customer | null;
  onDeliveryDateChange: (orderId: string, date: string | null) => void;
}

// Sections run edge to edge and are split by one divider style. Top sections keep
// their height, the receipt takes what's left (its items scroll), and the delivery
// card stays pinned to the bottom.
function OrderSidePanel({
  order,
  customer,
  onDeliveryDateChange,
}: OrderSidePanelProps) {
  return (
    <div className="flex flex-col h-full bg-white rounded-lg shadow overflow-hidden">
      {/* Header + progress */}
      <header className="shrink-0 px-4 py-3 border-b border-gray-200">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold mr-auto">
            {order ? `#${order.id}` : "New Order"}
          </h2>
          {/* A new order has no status or source yet, so no badges. */}
          {order && (
            <>
              <OptionBadge options={STATUS_OPTIONS} value={order.status} />
              <OptionBadge options={SOURCE_OPTIONS} value={order.source} />
            </>
          )}
        </div>
        {order && (
          <div className="mt-3">
            <OrderProgress status={order.status} />
          </div>
        )}
      </header>

      {order && (
        <>
          {/* Customer */}
          <section className="shrink-0 px-4 py-3 border-b border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-1">
              Customer
            </h3>
            {/* InboxItem has its own padding; pull it out so its content lines up with the heading. */}
            <div className="-mx-2">
              <InboxItem
                sender={customer?.name ?? order.customerName}
                profilePicture={
                  customer?.profilePictureUrl ??
                  initialsAvatar(order.customerName)
                }
                // Shows the channel this order came in on, not every channel the customer uses.
                platform={order.channel}
                time={
                  customer?.lastContactAt
                    ? formatRelativeTime(customer.lastContactAt)
                    : ""
                }
              />
            </div>
          </section>

          <OrderReceipt order={order} />

          <OrderDeliveryCard
            address={order.shippingAddress}
            expectedDelivery={order.expectedDelivery}
            canReschedule={isOpen(order)}
            onDeliveryDateChange={(date) => onDeliveryDateChange(order.id, date)}
          />
        </>
      )}
    </div>
  );
}

export default OrderSidePanel;
