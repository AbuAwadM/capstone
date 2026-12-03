import { Link } from "react-router";
import type { Customer } from "@/types/customer";
import type { Order } from "@/types/order";
import OptionBadge from "@/components/ui/OptionBadge";
import ContactRow from "@/components/ui/ContactRow";
import SidePanel, { PanelSection } from "@/components/ui/SidePanel";
import { SOURCE_OPTIONS, STATUS_OPTIONS } from "@/constants/orders";
import { customerPath } from "@/routes/paths";
import { isOpen } from "../utils";
import OrderProgress from "./OrderProgress";
import OrderReceipt from "./OrderReceipt";
import OrderDeliveryCard from "./OrderDeliveryCard";

interface OrderSidePanelProps {
  order: Order;
  // The order's customer; null if they aren't loaded (the order's own name is shown instead).
  customer: Customer | null;
  onDeliveryDateChange: (orderId: string, date: string) => void;
}

// Top sections keep their height, the receipt takes what's left (its items scroll),
// and the delivery card stays pinned to the bottom. On short screens the whole body scrolls.
function OrderSidePanel({
  order,
  customer,
  onDeliveryDateChange,
}: OrderSidePanelProps) {
  return (
    <SidePanel
      header={
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-gray-900 mr-auto">
            {order.id}
          </h2>
          <OptionBadge options={STATUS_OPTIONS} value={order.status} />
          <OptionBadge options={SOURCE_OPTIONS} value={order.source} />
        </div>
      }
    >
      <div className="flex flex-col flex-1 min-h-0 overflow-y-auto">
        <PanelSection className="shrink-0">
          <OrderProgress status={order.status} />
        </PanelSection>

        <PanelSection
          title="Customer"
          className="shrink-0"
          action={
            <Link
              to={customerPath(order.customerId)}
              className="text-sm font-medium text-blue-600 hover:underline rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              View customer
            </Link>
          }
        >
          {/* ContactRow has its own padding; pull it out so its content lines up with the heading. */}
          <div className="-mx-2 -my-2">
            <ContactRow
              sender={customer?.name ?? order.customerName}
              profilePicture={customer?.profilePictureUrl}
              // Shows the channel this order came in on, not every channel the customer uses.
              platform={order.channel}
              time=""
            />
          </div>
        </PanelSection>

        <OrderReceipt order={order} />

        <OrderDeliveryCard
          address={order.shippingAddress}
          expectedDelivery={order.expectedDelivery}
          canReschedule={isOpen(order)}
          onDeliveryDateChange={(date) => onDeliveryDateChange(order.id, date)}
        />
      </div>
    </SidePanel>
  );
}

export default OrderSidePanel;
