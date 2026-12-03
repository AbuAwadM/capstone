import type { ReactNode } from "react";

interface SidePanelProps {
  /** Fixed at the top, above a divider. */
  header: ReactNode;
  children: ReactNode;
}

/**
 * The white card every detail panel uses: a fixed header, then the body filling the rest.
 * The body controls its own padding and scrolling (see PanelSection).
 */
export default function SidePanel({ header, children }: SidePanelProps) {
  return (
    <div className="flex flex-col h-full overflow-hidden bg-white rounded-lg shadow">
      <header className="px-4 py-3 border-b border-gray-200 shrink-0">{header}</header>
      {children}
    </div>
  );
}

interface PanelSectionProps {
  title?: string;
  /** Shown on the right of the title, e.g. a "View all" link. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A block inside a SidePanel with the standard padding, divider and small heading. */
export function PanelSection({ title, action, className = "", children }: PanelSectionProps) {
  return (
    <section className={`px-4 py-3 border-b border-gray-200 last:border-b-0 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-2 mb-2">
          {title && <h3 className="text-sm font-semibold text-gray-700">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
