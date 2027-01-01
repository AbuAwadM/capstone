// Types mirror backend/modules/dashboard/schemas.py.
import { throwIfFailed } from "@/api/products";
import type { DailyOrders, Dashboard } from "@/types/dashboard";
import { apiFetch } from "./client";

/** What GET /api/dashboard returns (DashboardOut). */
interface DashboardOut {
  stats: {
    total_sales: number;
    open_orders: number;
    inventory_value: number;
    items_in_inventory: number;
    total_products: number;
    customers_today: number;
  };
  attention: {
    pending_orders: number;
    overdue_orders: number;
    low_stock_products: number;
    out_of_stock_products: number;
  };
  daily_orders: DailyOrders[];
  top_products: {
    id: number;
    name: string;
    image_url: string | null;
    units_sold: number;
    amount: number;
  }[];
}

// Relative URL: in dev, Vite proxies /api to the backend (see vite.config.ts).
const BASE_URL = "/api/dashboard";

function toDashboard({ stats, attention, daily_orders, top_products }: DashboardOut): Dashboard {
  return {
    stats: {
      totalSales: stats.total_sales,
      openOrders: stats.open_orders,
      inventoryValue: stats.inventory_value,
      itemsInInventory: stats.items_in_inventory,
      totalProducts: stats.total_products,
      customersToday: stats.customers_today,
    },
    attention: {
      pendingOrders: attention.pending_orders,
      overdueOrders: attention.overdue_orders,
      lowStockProducts: attention.low_stock_products,
      outOfStockProducts: attention.out_of_stock_products,
    },
    dailyOrders: daily_orders,
    topProducts: top_products.map((product) => ({
      id: product.id,
      name: product.name,
      imageUrl: product.image_url,
      unitsSold: product.units_sold,
      amount: product.amount,
    })),
  };
}

/** The dashboard, with daily orders and top products for the last `days` days. */
export async function fetchDashboard(days: number, signal?: AbortSignal): Promise<Dashboard> {
  const query = new URLSearchParams({
    days: String(days),
    // So "today" starts at midnight here, not at midnight UTC.
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const response = await apiFetch(`${BASE_URL}?${query}`, { signal });
  await throwIfFailed(response);
  return toDashboard((await response.json()) as DashboardOut);
}
