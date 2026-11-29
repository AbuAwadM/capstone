import type { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  /** Tailwind colour classes, e.g. "bg-green-100 text-green-800". */
  className?: string;
}

export default function Badge({
  children,
  className = "bg-gray-100 text-gray-800",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-medium ${className}`}
    >
      {children}
    </span>
  );
}
