import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import Panel from "@/components/ui/Panel";
import { useAuth } from "@/hooks/useAuth";
import { canOpen } from "@/routes/access";
import { PATHS } from "@/routes/paths";
import type { DashboardAttention } from "@/types/dashboard";

interface AttentionItem {
  label: string;
  count: number;
  path: string;
}

/** What needs a human agent now. Rows link to the page where it's fixed, if they may open it. */
export default function AttentionList({ attention }: { attention: DashboardAttention }) {
  const { agent } = useAuth();

  const items: AttentionItem[] = [
    { label: "Overdue orders", count: attention.overdueOrders, path: PATHS.orders },
    { label: "Pending orders", count: attention.pendingOrders, path: PATHS.orders },
    { label: "Out of stock", count: attention.outOfStockProducts, path: PATHS.products },
    { label: "Low stock", count: attention.lowStockProducts, path: PATHS.products },
  ].filter((item) => item.count > 0);

  return (
    <Panel>
      <h2 className="text-base font-semibold text-gray-800">Needs attention</h2>
      {items.length === 0 ? (
        <p className="py-8 text-sm text-center text-gray-500">Nothing needs attention right now.</p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100">
          {items.map(({ label, count, path }) => {
            const content = (
              <>
                <span className="flex-1 text-gray-700">{label}</span>
                <span className="font-semibold text-gray-900 tabular-nums">
                  {count.toLocaleString("en-US")}
                </span>
              </>
            );
            return (
              <li key={label}>
                {agent && canOpen(agent, path) ? (
                  <Link
                    to={path}
                    className="flex items-center gap-2 px-2 py-3 -mx-2 text-sm rounded-md hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                  >
                    {content}
                    <ChevronRight size={16} aria-hidden="true" className="text-gray-400" />
                  </Link>
                ) : (
                  <div className="flex items-center gap-2 py-3 text-sm">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
