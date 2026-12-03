import type { OrderStatus } from "@/types/order";
import { STATUS_OPTIONS } from "../constants";
import { getOrderSteps, type StepState } from "../utils";

const BAR_CLASS_NAME: Record<StepState, string> = {
  done: "bg-blue-500",
  current: "bg-blue-200",
  upcoming: "bg-gray-200",
  failed: "bg-rose-300",
};

const LABEL_CLASS_NAME: Record<StepState, string> = {
  done: "text-gray-700",
  current: "text-blue-700 font-medium",
  upcoming: "text-gray-400",
  failed: "text-rose-700",
};

function statusLabel(status: OrderStatus): string {
  return STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

interface OrderProgressProps {
  status: OrderStatus;
}

/** The order's steps from pending to delivered, built from its current status. */
function OrderProgress({ status }: OrderProgressProps) {
  const steps = getOrderSteps(status);

  return (
    <ol aria-label="Order progress" className="flex gap-2">
      {steps.map((step) => (
        <li
          key={step.status}
          aria-current={step.state === "current" ? "step" : undefined}
          className="flex flex-1 flex-col gap-1"
        >
          <div className={`h-1 w-full rounded-full ${BAR_CLASS_NAME[step.state]}`} />
          <span className={`text-xs ${LABEL_CLASS_NAME[step.state]}`}>
            {/* A returned order failed at delivery, so that step says what happened. */}
            {status === "returned" && step.state === "failed"
              ? statusLabel("returned")
              : statusLabel(step.status)}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default OrderProgress;
