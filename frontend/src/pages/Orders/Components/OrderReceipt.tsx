import type { Order } from "@/types/order";
import { formatPrice } from "@/utils/format";
import { PanelSection } from "@/components/ui/SidePanel";
import Thumbnail from "@/components/ui/Thumbnail";
import PaymentBadge from "./PaymentBadge";

interface OrderReceiptProps {
  order: Order;
}

/** Items + delivery = total. Fills the panel's free height; only the item list scrolls. */
function OrderReceipt({ order }: OrderReceiptProps) {
  const subtotal = order.lineItems.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  return (
    <PanelSection title="Receipt" className="flex flex-col flex-1 min-h-40">
      <ul className="flex-1 min-h-0 overflow-y-auto space-y-2">
        {order.lineItems.map((line, index) => (
          // The same product can appear on two lines (e.g. two sizes), so the index keeps keys unique.
          <li key={`${line.productId}-${index}`} className="flex items-center gap-3 text-sm">
            <Thumbnail src={line.imageUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-gray-900">{line.name}</p>
              <p className="text-xs text-gray-500">
                {line.quantity} × {formatPrice(line.unitPrice)}
              </p>
            </div>
            <span className="text-gray-900 tabular-nums">
              {formatPrice(line.unitPrice * line.quantity)}
            </span>
          </li>
        ))}
      </ul>

      {/* Totals stay visible while the items scroll. */}
      <dl className="shrink-0 mt-3 space-y-1 border-t border-dashed border-gray-300 pt-3 text-sm">
        <div className="flex justify-between text-gray-600">
          <dt>Subtotal</dt>
          <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
        </div>
        <div className="flex justify-between text-gray-600">
          <dt>Delivery</dt>
          <dd className="tabular-nums">{formatPrice(order.deliveryFee)}</dd>
        </div>
        {/* The stored total, the same number the table shows. */}
        <div className="flex justify-between pt-1 font-semibold text-gray-900">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatPrice(order.total)}</dd>
        </div>
        <div className="flex items-center justify-between text-gray-600">
          <dt>Payment (cash on delivery)</dt>
          <dd>
            <PaymentBadge order={order} />
          </dd>
        </div>
      </dl>
    </PanelSection>
  );
}

export default OrderReceipt;
