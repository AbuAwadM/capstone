import type { ReactNode } from "react";

interface StatCardProps {
  title: string;
  value: ReactNode;
  /** A few words on what the number counts. */
  hint?: string;
}

export default function StatCard({ title, value, hint }: StatCardProps) {
  return (
    <div className="flex flex-col gap-1 p-4 bg-white">
      <h3 className="text-sm font-medium text-gray-500">{title}</h3>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}
