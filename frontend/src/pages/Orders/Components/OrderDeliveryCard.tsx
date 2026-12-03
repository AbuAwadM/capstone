import { useId } from "react";
import type { ShippingAddress } from "@/types/order";
import { formatDate } from "@/utils/format";
import { todayIsoDate } from "../utils";

interface OrderDeliveryCardProps {
  address: ShippingAddress;
  expectedDelivery: string | null; // ISO date
  /** Only open orders can be (re)scheduled; closed ones show the date read-only. */
  canReschedule: boolean;
  onDeliveryDateChange: (date: string | null) => void;
}

function OrderDeliveryCard({
  address,
  expectedDelivery,
  canReschedule,
  onDeliveryDateChange,
}: OrderDeliveryCardProps) {
  const dateInputId = useId();

  return (
    // Pinned footer: the grey fill sets it apart as its own box without a second border.
    <section className="shrink-0 border-t border-gray-200 bg-gray-50 px-4 py-3">
      <h3 className="text-sm font-semibold text-gray-700 mb-1">
        Shipping Address
      </h3>
      <address className="not-italic text-sm text-gray-900">
        <p className="font-medium">{address.recipientName}</p>
        <p>{address.details}</p>
        <p>{address.city}</p>
        {/* Spaces are dropped from the link so phones dial it correctly. */}
        <a
          href={`tel:${address.phone.replace(/\s/g, "")}`}
          className="text-blue-600 hover:underline tabular-nums"
        >
          {address.phone}
        </a>
      </address>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-200 pt-3 text-sm">
        {canReschedule ? (
          <label htmlFor={dateInputId} className="text-gray-600">
            Expected delivery
          </label>
        ) : (
          <span className="text-gray-600">Expected delivery</span>
        )}
        {canReschedule ? (
          <input
            id={dateInputId}
            type="date"
            // No past dates when scheduling; an overdue date still shows until it's changed.
            min={todayIsoDate()}
            value={expectedDelivery ?? ""}
            onChange={(event) => onDeliveryDateChange(event.target.value || null)}
            className="px-2 py-1 text-sm text-gray-900 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        ) : (
          <span className="text-gray-900">
            {expectedDelivery ? formatDate(expectedDelivery) : "—"}
          </span>
        )}
      </div>
    </section>
  );
}

export default OrderDeliveryCard;
