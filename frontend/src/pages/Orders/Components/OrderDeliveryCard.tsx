import { useId, useState } from "react";
import Button from "@/components/ui/Button";
import { PanelSection } from "@/components/ui/SidePanel";
import type { ShippingAddress } from "@/types/order";
import { formatDate, toTelHref } from "@/utils/format";
import { todayIsoDate } from "../utils";

interface OrderDeliveryCardProps {
  address: ShippingAddress;
  expectedDelivery: string | null; // ISO date
  /** Only open orders can be (re)scheduled; closed ones show the date read-only. */
  canReschedule: boolean;
  onDeliveryDateChange: (date: string) => void;
}

function OrderDeliveryCard({
  address,
  expectedDelivery,
  canReschedule,
  onDeliveryDateChange,
}: OrderDeliveryCardProps) {
  const dateInputId = useId();
  // The date is only changed when the admin presses Save, not on every keystroke in the box.
  const [date, setDate] = useState(expectedDelivery ?? "");
  // A full date that isn't in the past. The box is emptied while typing, so empty is never saved.
  const canSave = date !== (expectedDelivery ?? "") && date !== "" && date >= todayIsoDate();

  function handleSave() {
    // TODO: send the new date through the FastAPI endpoint.
    onDeliveryDateChange(date);
  }

  return (
    // Pinned to the bottom; the grey fill sets it apart from the receipt above.
    <PanelSection title="Shipping address" className="shrink-0 bg-gray-50">
      <address className="not-italic text-sm text-gray-900">
        <p className="font-medium">{address.recipientName}</p>
        <p>{address.details}</p>
        <p>{address.city}</p>
        <a
          href={toTelHref(address.phone)}
          className="text-blue-600 hover:underline tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          {address.phone}
        </a>
      </address>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-3 text-sm">
        {canReschedule ? (
          <>
            <label htmlFor={dateInputId} className="text-gray-600">
              Expected delivery
            </label>
            <div className="flex items-center gap-2">
              <input
                id={dateInputId}
                type="date"
                // No past dates when scheduling; an overdue date still shows until it's changed.
                min={todayIsoDate()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="px-2 py-1 text-sm text-gray-900 bg-white border border-gray-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              <Button size="small" onClick={handleSave} disabled={!canSave}>
                Save date
              </Button>
            </div>
          </>
        ) : (
          <>
            <span className="text-gray-600">Expected delivery</span>
            <span className="text-gray-900">
              {expectedDelivery ? formatDate(expectedDelivery) : "—"}
            </span>
          </>
        )}
      </div>
    </PanelSection>
  );
}

export default OrderDeliveryCard;
