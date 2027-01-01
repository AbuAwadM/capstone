export interface DashboardStats {
  totalSales: number; // paid orders, all time
  openOrders: number;
  inventoryValue: number;
  itemsInInventory: number;
  totalProducts: number;
  customersToday: number; // different customers who wrote to the shop today
}

export interface DashboardAttention {
  pendingOrders: number;
  overdueOrders: number;
  lowStockProducts: number;
  outOfStockProducts: number;
}

export interface DailyOrders {
  day: string; // ISO date, e.g. "2026-11-24"
  orders: number;
  amount: number;
}

export interface TopProduct {
  id: number;
  name: string;
  imageUrl: string | null;
  unitsSold: number;
  amount: number;
}

export interface Dashboard {
  stats: DashboardStats;
  attention: DashboardAttention;
  dailyOrders: DailyOrders[]; // every day of the period, oldest first
  topProducts: TopProduct[];
}
