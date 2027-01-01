import { useAuth } from "@/hooks/useAuth";

export default function DashboardHeading() {
  const { agent } = useAuth();
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-3xl font-bold tracking-tight text-gray-900">
        Welcome{agent ? `, ${agent.name}` : ""}
      </h1>
      <p className="text-sm font-medium text-gray-500">{today}</p>
    </header>
  );
}
