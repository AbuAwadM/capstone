import { useState, type KeyboardEvent } from "react";
import Panel from "@/components/ui/Panel";
import type { DailyOrders } from "@/types/dashboard";
import { formatDate, formatPrice } from "@/utils/format";
import { axisTicks, countOf, formatAxisPrice, formatDay } from "../utils";

// At most this many dates fit under the chart without touching.
const MAX_DAY_LABELS = 7;

/** Keeps the tooltip inside the chart near its edges. */
function tooltipShift(position: number): string {
  if (position < 0.15) return "translateX(0)";
  if (position > 0.85) return "translateX(-100%)";
  return "translateX(-50%)";
}

/** One column per day. Hover a day, or focus the chart and use the arrow keys, to read it. */
export default function OrdersChart({ days }: { days: DailyOrders[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const totalOrders = days.reduce((sum, day) => sum + day.orders, 0);
  const totalAmount = days.reduce((sum, day) => sum + day.amount, 0);
  const ticks = axisTicks(Math.max(...days.map((day) => day.amount), 0));
  const axisMax = ticks[ticks.length - 1];
  const labelEvery = Math.ceil(days.length / MAX_DAY_LABELS);
  // Undefined when nothing is picked, or the period just got shorter.
  const active = activeIndex === null ? undefined : days[activeIndex];
  const activePosition = ((activeIndex ?? 0) + 0.5) / days.length;

  function handleKeyDown(event: KeyboardEvent) {
    const last = days.length - 1;
    const current = Math.min(activeIndex ?? last, last);
    const next = {
      ArrowLeft: Math.max(current - 1, 0),
      ArrowRight: Math.min(current + 1, last),
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActiveIndex(next);
  }

  return (
    <Panel>
      <h2 className="text-base font-semibold text-gray-800">Order value by day</h2>
      <p className="text-xs text-gray-500">
        By the day the order was placed, without cancelled and returned
      </p>

      {totalOrders === 0 ? (
        <p className="py-24 text-sm text-center text-gray-500">No orders in this period.</p>
      ) : (
        <>
          <p className="mt-3 text-sm text-gray-600">
            <span className="text-xl font-bold text-gray-900">{formatPrice(totalAmount)}</span> from{" "}
            {countOf(totalOrders, "order")}
          </p>

          <div className="flex gap-3 pt-2 mt-4">
            <div
              aria-hidden="true"
              className="flex flex-col-reverse justify-between h-56 -my-2 text-xs text-right text-gray-500 tabular-nums box-content"
            >
              {ticks.map((tick) => (
                <span key={tick} className="leading-4">
                  {formatAxisPrice(tick, axisMax)}
                </span>
              ))}
            </div>

            <div className="flex-1 min-w-0">
              <div
                role="group"
                tabIndex={0}
                aria-label={`Order value by day, ${formatDate(days[0].day)} to ${formatDate(days[days.length - 1].day)}. Use the arrow keys to read each day.`}
                onKeyDown={handleKeyDown}
                onFocus={() => setActiveIndex((current) => current ?? days.length - 1)}
                onBlur={() => setActiveIndex(null)}
                onPointerLeave={() => setActiveIndex(null)}
                className="relative h-52 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-4"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex flex-col-reverse justify-between"
                >
                  {ticks.map((tick) => (
                    <div key={tick} className="h-px -my-px bg-gray-200" />
                  ))}
                </div>

                <div aria-hidden="true" className="absolute inset-0 flex">
                  {days.map((day, index) => (
                    // The whole column reacts to the pointer, not just the painted bar.
                    <div
                      key={day.day}
                      onPointerEnter={() => setActiveIndex(index)}
                      className={`flex items-end justify-center flex-1 min-w-0 px-px ${
                        index === activeIndex ? "bg-gray-900/5" : ""
                      }`}
                    >
                      <div
                        className="w-full max-w-6 rounded-t bg-[#257de0]"
                        style={{ height: `${(day.amount / axisMax) * 100}%` }}
                      />
                    </div>
                  ))}
                </div>

                <div
                  role="status"
                  className="absolute z-10 pointer-events-none bottom-full"
                  style={{
                    left: `${activePosition * 100}%`,
                    transform: tooltipShift(activePosition),
                  }}
                >
                  {active && (
                    <div className="px-3 py-2 mb-1 text-xs text-gray-600 bg-white border border-gray-200 rounded-lg shadow-md whitespace-nowrap">
                      <p className="text-sm font-semibold text-gray-900">
                        {formatPrice(active.amount)}
                      </p>
                      <p>
                        {countOf(active.orders, "order")} · {formatDay(active.day)}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div aria-hidden="true" className="flex h-4 mt-2 text-xs text-gray-500">
                {days.map((day, index) => (
                  <div key={day.day} className="relative flex-1 min-w-0">
                    {/* Counted back from today, so the last day always has its date. */}
                    {(days.length - 1 - index) % labelEvery === 0 && (
                      <span className="absolute -translate-x-1/2 left-1/2 whitespace-nowrap">
                        {formatDay(day.day)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <details className="mt-4 text-sm">
            <summary className="text-gray-600 cursor-pointer w-fit hover:text-gray-900">
              Show as a table
            </summary>
            <div className="mt-2 overflow-y-auto max-h-64">
              <table className="w-full text-left">
                <thead className="sticky top-0 text-gray-500 bg-gray-50">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Day</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Orders</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Order value</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((day) => (
                    <tr key={day.day} className="border-b border-gray-100">
                      <td className="px-3 py-1.5 text-gray-700">{formatDate(day.day)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{day.orders}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {formatPrice(day.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Panel>
  );
}
