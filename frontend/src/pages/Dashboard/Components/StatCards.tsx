import StatCard from "@/components/ui/StatCard";
import type { DashboardStats } from "@/types/dashboard";
import { formatPrice } from "@/utils/format";

export default function StatCards({ stats }: { stats: DashboardStats }) {
  const cards = [
    { title: "Total sales", value: formatPrice(stats.totalSales), hint: "Paid orders, all time" },
    { title: "Current orders", value: stats.openOrders, hint: "Not delivered yet" },
    {
      title: "Inventory value",
      value: formatPrice(stats.inventoryValue),
      hint: "At selling price",
    },
    { title: "Items in inventory", value: stats.itemsInInventory, hint: "Units in stock" },
    { title: "Total products", value: stats.totalProducts, hint: "In the catalog" },
    { title: "Customers today", value: stats.customersToday, hint: "Wrote to the shop" },
  ];

  return (
    <section
      aria-label="Shop totals"
      className="grid grid-cols-1 gap-px overflow-hidden bg-gray-100 rounded-lg shadow sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"
    >
      {cards.map(({ title, value, hint }) => (
        <StatCard
          key={title}
          title={title}
          value={typeof value === "number" ? value.toLocaleString("en-US") : value}
          hint={hint}
        />
      ))}
    </section>
  );
}
