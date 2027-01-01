import { useEffect, useState } from "react";
import { fetchDashboard } from "@/api/dashboard";
import Button from "@/components/ui/Button";
import ButtonGroup from "@/components/ui/ButtonGroup";
import type { Dashboard } from "@/types/dashboard";
import AttentionList from "./Components/AttentionList";
import DashboardHeading from "./Components/DashboardHeading";
import OrdersChart from "./Components/OrdersChart";
import StatCards from "./Components/StatCards";
import TopProducts from "./Components/TopProducts";

// How many days back the chart and top products go. The backend allows up to 90.
const PERIODS = [7, 30, 90];
const DEFAULT_PERIOD = 30;

// One load of the page. Picking a period or trying again makes a new one.
interface DashboardRequest {
  days: number;
}

function DashboardPage() {
  const [request, setRequest] = useState<DashboardRequest>({ days: DEFAULT_PERIOD });
  // Kept while another period loads, so the page doesn't flash empty.
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<DashboardRequest | null>(null);
  const isLoading = finished !== request;

  // Aborting drops the answer for a period that's no longer picked.
  useEffect(() => {
    const controller = new AbortController();
    fetchDashboard(request.days, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDashboard(data);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        // Old numbers under a newly picked period would be wrong, so drop them.
        setDashboard(null);
        setError(reason instanceof Error ? reason.message : "Something went wrong");
      })
      .finally(() => {
        if (!controller.signal.aborted) setFinished(request);
      });
    return () => controller.abort();
  }, [request]);

  return (
    // Not a flex column: that would squeeze the cards instead of scrolling.
    <div className="h-full p-8 space-y-6 overflow-y-auto">
      <DashboardHeading />

      {dashboard ? (
        <>
          <StatCards stats={dashboard.stats} />
          <AttentionList attention={dashboard.attention} />

          <section aria-labelledby="period-heading" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="period-heading" className="text-xl font-semibold text-gray-800">
                Last {request.days} days
              </h2>
              <ButtonGroup
                size="small"
                buttons={PERIODS.map((days) => ({
                  label: `${days} days`,
                  active: days === request.days,
                  onClick: () => setRequest({ days }),
                }))}
              />
            </div>
            <div
              aria-busy={isLoading}
              className={`grid gap-4 items-start xl:grid-cols-3 transition-opacity ${
                isLoading ? "opacity-50" : ""
              }`}
            >
              <div className="min-w-0 xl:col-span-2">
                <OrdersChart days={dashboard.dailyOrders} />
              </div>
              <TopProducts products={dashboard.topProducts} />
            </div>
          </section>
        </>
      ) : isLoading ? (
        <p role="status" className="py-24 text-sm text-center text-gray-500">
          Loading dashboard…
        </p>
      ) : (
        <div role="alert" className="flex flex-col items-center gap-4 py-24 text-sm text-gray-600">
          <p>Could not load the dashboard: {error}</p>
          <Button type="button" onClick={() => setRequest({ days: request.days })}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

export default DashboardPage;
