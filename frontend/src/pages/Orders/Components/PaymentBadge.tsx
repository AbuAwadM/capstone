import OptionBadge from "@/components/ui/OptionBadge";
import { PAYMENT_OPTIONS } from "@/constants/orders";
import type { Order } from "@/types/order";
import { isPaymentNotApplicable } from "../utils";

/** The order's payment badge, or a muted "—" when no payment was ever due. */
function PaymentBadge({ order }: { order: Order }) {
  if (isPaymentNotApplicable(order)) {
    return (
      <span className="text-gray-500">
        <span aria-hidden="true">—</span>
        <span className="sr-only">No payment due</span>
      </span>
    );
  }
  return <OptionBadge options={PAYMENT_OPTIONS} value={order.payment} />;
}

export default PaymentBadge;
