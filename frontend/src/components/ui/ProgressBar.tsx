import type { ReactNode } from "react";

interface ProgressBarProps {
  value: number;
  /** The value that fills the bar. Keep it fixed (e.g. while filtering) so bars stay comparable. */
  max: number;
  /** Tailwind background class for the filled part. */
  barClassName?: string;
  /** Shown beside the bar, e.g. the number itself. */
  children?: ReactNode;
}

export default function ProgressBar({
  value,
  max,
  barClassName = "bg-gray-500",
  children,
}: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;

  return (
    <div className="flex items-center gap-3">
      {/* Decorative — the content beside it carries the value for screen readers. */}
      <div aria-hidden="true" className="w-24 h-2 overflow-hidden bg-gray-200 rounded-full">
        <div
          className={`h-full rounded-full ${barClassName}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      {children}
    </div>
  );
}
