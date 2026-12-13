import { Link } from "react-router";
import type { Order } from "@/types/order";
import { orderPath } from "@/routes/paths";
import OptionBadge from "@/components/ui/OptionBadge";
import { formatDate, formatPrice } from "@/utils/format";
import { STATUS_OPTIONS } from "@/pages/Orders/constants";

interface CustomerOrderListProps {
  orders: Order[]; // newest first
}

function CustomerOrderList({ orders }: CustomerOrderListProps) {
  return (
    <section className="px-4 py-3 border-b border-gray-200">
      <h3 className="text-sm font-semibold text-gray-700 mb-2">Orders</h3>
      {orders.length === 0 ? (
        <p className="text-sm text-gray-500">No orders yet.</p>
      ) : (
        // -mx-2 + px-2: the hover background reaches past the text without shifting it.
        <ul className="-mx-2 space-y-1">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                to={orderPath(order.id)}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">#{order.id}</p>
                  <p className="text-xs text-gray-500">
                    {formatDate(order.placedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-900 tabular-nums">
                    {formatPrice(order.total)}
                  </span>
                  <OptionBadge options={STATUS_OPTIONS} value={order.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default CustomerOrderList;
