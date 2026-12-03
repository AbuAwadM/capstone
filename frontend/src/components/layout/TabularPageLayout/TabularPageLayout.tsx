import type { ReactNode } from "react";
import { X } from "lucide-react";
import Drawer from "@/components/ui/Drawer";
import { MEDIA, useMediaQuery } from "@/hooks/useMediaQuery";
import ToolBox, { type ToolBoxProps } from "./ToolBox";
import EmptySidePanel from "./EmptySidePanel";

export type { FilterValues, FilterConfig, StatItem } from "./ToolBox";
export type { Column } from "./Table";
export { default as Table } from "./Table";

// Selection value that opens the side panel on a blank "New ..." form instead of a row.
export const NEW_ROW_ID = "new";

interface TabularPageLayoutProps extends ToolBoxProps {
  /** Main content, e.g. the table. */
  children?: ReactNode;
  /** Side panel content for the selected row, or null when nothing is selected. */
  aside?: ReactNode;
  /** Shown in the side panel's place on wide screens while `aside` is null. */
  emptyAsideMessage: string;
  /** Clears the selection. Narrow screens show the panel as a drawer, and this closes it. */
  onAsideClose: () => void;
}

/**
 * Table page with a toolbox on top and a side panel for the selected row.
 * From xl up the panel sits beside the table; below that it opens as a drawer only while a row is selected.
 */
export default function TabularPageLayout({
  children,
  aside = null,
  emptyAsideMessage,
  onAsideClose,
  ...toolBoxProps
}: TabularPageLayoutProps) {
  const isWide = useMediaQuery(MEDIA.xl);
  const hasAside = aside !== null && aside !== false;

  return (
    <div className="flex h-full gap-4 p-4">
      <div className="flex flex-col flex-1 min-w-0 gap-4">
        <ToolBox {...toolBoxProps} />
        <div className="flex-1 min-h-0">{children}</div>
      </div>
      {isWide ? (
        <aside className="w-[30%] max-w-md shrink-0 overflow-hidden">
          {hasAside ? aside : <EmptySidePanel message={emptyAsideMessage} />}
        </aside>
      ) : (
        <Drawer open={hasAside} label={`${toolBoxProps.topic} details`} onClose={onAsideClose}>
          <div className="flex flex-col h-full gap-2 p-2">
            <button
              type="button"
              onClick={onAsideClose}
              className="inline-flex items-center self-end gap-1 px-2 py-1 text-sm font-medium text-gray-600 rounded-md hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X size={16} aria-hidden="true" />
              Close
            </button>
            <div className="flex-1 min-h-0">{aside}</div>
          </div>
        </Drawer>
      )}
    </div>
  );
}
