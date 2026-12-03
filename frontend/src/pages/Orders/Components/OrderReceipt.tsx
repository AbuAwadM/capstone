import type { Order } from "@/types/order";
import { formatPrice } from "@/utils/format";
import Thumbnail from "@/components/ui/Thumbnail";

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
    <section className="flex flex-col flex-1 min-h-0 py-3">
      <h3 className="shrink-0 px-4 text-sm font-semibold text-gray-700 mb-2">
        Receipt
      </h3>

      <ul className="flex-1 min-h-0 overflow-y-auto px-4 space-y-2">
        {order.lineItems.map((line) => (
          <li key={line.productId} className="flex items-center gap-3 text-sm">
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
      <dl className="shrink-0 mx-4 mt-3 space-y-1 border-t border-dashed border-gray-300 pt-3 text-sm">
        <div className="flex justify-between text-gray-600">
          <dt>Subtotal</dt>
          <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
        </div>
        <div className="flex justify-between text-gray-600">
          <dt>Delivery</dt>
          <dd className="tabular-nums">{formatPrice(order.deliveryFee)}</dd>
        </div>
        <div className="flex justify-between pt-1 font-semibold text-gray-900">
          <dt>Total</dt>
          <dd className="tabular-nums">
            {formatPrice(subtotal + order.deliveryFee)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export default OrderReceipt;
