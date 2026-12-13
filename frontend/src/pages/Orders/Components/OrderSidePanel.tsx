import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { updateOrder, type OrderUpdate } from "@/api/orders";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import OptionBadge from "@/components/ui/OptionBadge";
import type { Order } from "@/types/order";
import InboxItem from "@/pages/AgentConsole/Inbox/InboxItem";
import { formatRelativeTime, initialsAvatar } from "@/utils/format";
import { SOURCE_OPTIONS, STATUS_OPTIONS } from "../constants";
import { getStatusMoves, isOpen } from "../utils";
import OrderProgress from "./OrderProgress";
import OrderReceipt from "./OrderReceipt";
import OrderDeliveryCard from "./OrderDeliveryCard";

// The confirm dialog for cancelling. Both put the items back in stock, so they're final.
const CANCEL_MESSAGES: Partial<Record<Order["status"], string>> = {
  cancelled: "The order is stopped and its items go back in stock. This can't be undone.",
  returned: "The order has shipped, so it's marked returned: the customer refused it. The items go back in stock and the order stays unpaid. This can't be undone.",
};

function statusLabel(status: Order["status"]): string {
  return STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

interface OrderSidePanelProps {
  order: Order;
  // Called with the order as the backend saved it, so the page can update its row.
  onUpdated: (order: Order) => void;
}

// Sections run edge to edge and are split by one divider style. Top sections keep
// their height, the receipt takes what's left (its items scroll), and the delivery
// card stays pinned to the bottom.
function OrderSidePanel({ order, onUpdated }: OrderSidePanelProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);

  async function save(changes: OrderUpdate) {
    setIsSaving(true);
    setError(null);
    try {
      onUpdated(await updateOrder(order.id, changes));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the order");
    } finally {
      setIsSaving(false);
    }
  }

  const moves = getStatusMoves(order.status);

  return (
    <div className="flex flex-col h-full bg-white rounded-lg shadow overflow-hidden">
      {/* Header + progress + actions */}
      <header className="shrink-0 px-4 py-3 border-b border-gray-200">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold mr-auto">#{order.id}</h2>
          <OptionBadge options={STATUS_OPTIONS} value={order.status} />
          <OptionBadge options={SOURCE_OPTIONS} value={order.source} />
        </div>
        <div className="mt-3">
          <OrderProgress status={order.status} />
        </div>

        {/* Always the same three buttons, side by side; a move that isn't possible from
            this status is disabled. Orders are never deleted: an unwanted one is cancelled. */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button
            size="small"
            color="clear"
            disabled={isSaving || !moves.back}
            onClick={() => moves.back && void save({ status: moves.back })}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            Step back
            {moves.back && <span className="sr-only"> to {statusLabel(moves.back)}</span>}
          </Button>
          <Button
            size="small"
            disabled={isSaving || !moves.ahead}
            onClick={() => moves.ahead && void save({ status: moves.ahead })}
          >
            Step ahead
            {moves.ahead && <span className="sr-only"> to {statusLabel(moves.ahead)}</span>}
            <ChevronRight size={14} aria-hidden="true" />
          </Button>
          <Button
            size="small"
            color="danger"
            disabled={isSaving || !moves.cancel}
            onClick={() => setIsCancelDialogOpen(true)}
          >
            Cancel order
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
      </header>

      {/* Customer */}
      <section className="shrink-0 px-4 py-3 border-b border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Customer</h3>
        {/* InboxItem has its own padding; pull it out so its content lines up with the heading. */}
        <div className="-mx-2">
          <InboxItem
            sender={order.customerName}
            profilePicture={order.customerPictureUrl ?? initialsAvatar(order.customerName)}
            // Shows the channel this order came in on, not every channel the customer uses.
            platform={order.channel}
            // When the order was placed; the customer's last contact needs the customers API.
            time={formatRelativeTime(order.placedAt)}
          />
        </div>
      </section>

      <OrderReceipt order={order} />

      <OrderDeliveryCard
        address={order.shippingAddress}
        expectedDelivery={order.expectedDelivery}
        canReschedule={isOpen(order) && !isSaving}
        onDeliveryDateChange={(date) => void save({ expected_delivery: date })}
      />

      <ConfirmDialog
        open={isCancelDialogOpen}
        title="Cancel order?"
        message={(moves.cancel && CANCEL_MESSAGES[moves.cancel]) ?? ""}
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        tone="danger"
        onConfirm={() => {
          setIsCancelDialogOpen(false);
          if (moves.cancel) void save({ status: moves.cancel });
        }}
        onCancel={() => setIsCancelDialogOpen(false)}
      />
    </div>
  );
}

export default OrderSidePanel;
