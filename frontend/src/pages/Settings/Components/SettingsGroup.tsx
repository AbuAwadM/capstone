import { useId, type ReactNode } from "react";

interface SettingsGroupProps {
  title: string;
  description?: string;
  /** Shown on the right of the title, e.g. a switch or a status badge. */
  action?: ReactNode;
  children?: ReactNode;
}

// One block of related settings. Groups are split by the same divider the side panels use.
// Named by its title, so repeated controls (e.g. each channel's "App secret") have context.
function SettingsGroup({ title, description, action, children }: SettingsGroupProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="py-4 border-b border-gray-200 last:border-b-0">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id={titleId} className="text-sm font-semibold text-gray-700">
            {title}
          </h3>
          {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
        </div>
        {action}
      </div>
      {children && <div className="flex flex-col gap-3 mt-3 max-w-xl">{children}</div>}
    </section>
  );
}

export default SettingsGroup;
