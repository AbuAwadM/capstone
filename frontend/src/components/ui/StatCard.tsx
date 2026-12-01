import type { ReactNode } from "react";

interface StatCardProps {
  title: string;
  value: ReactNode;
  id?: string;
}

export default function StatCard({ id, title, value }: StatCardProps) {
  return (
    <div id={id} className="flex flex-col gap-1 p-4 bg-white">
      <h3 className="text-sm font-medium text-gray-500">{title}</h3>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );
}
