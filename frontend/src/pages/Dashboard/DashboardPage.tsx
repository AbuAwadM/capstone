import StatCard from "@/components/ui/StatCard";
import { useAuth } from "@/hooks/useAuth";
import type { Stat } from "@/types/dashboard";
import { MOCK_DASHBOARD_STATS } from "@/data/mocks";

// Placeholder data — replace with the response from the FastAPI endpoint.
const STATS: Stat[] = MOCK_DASHBOARD_STATS;

function formatToday(date = new Date()): string {
  return date.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });
}

function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="h-full p-4 overflow-y-auto sm:p-8">
      <header className="flex flex-col gap-1 mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          Welcome{user ? `, ${user.username}` : ""}
        </h1>
        <p className="text-sm font-medium text-gray-500">{formatToday()}</p>
      </header>
      <h2 className="text-lg font-semibold text-gray-800">Overview</h2>
      <div className="grid grid-cols-1 gap-px mt-4 overflow-hidden bg-gray-200 rounded-lg shadow sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {STATS.map((stat) => (
          <StatCard key={stat.id} {...stat} />
        ))}
      </div>
    </div>
  );
}

export default DashboardPage;
