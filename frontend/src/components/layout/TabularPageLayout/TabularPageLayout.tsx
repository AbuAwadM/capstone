import type { ReactNode } from "react";
import ToolBox, { type ToolBoxProps } from "./ToolBox";

export type { FilterValues, FilterConfig, StatItem } from "./ToolBox";

export { default as Table } from "./Table";
export { default as EmptySidePanel } from "./EmptySidePanel";

// Selection value that opens the side panel on a blank "New ..." form instead of a row.
export const NEW_ROW_ID = "new";
export type { Column, TableProps } from "./Table";

interface TabularPageLayoutProps extends ToolBoxProps {
  /** Main content, e.g. the table. */
  children?: ReactNode;
  /** Side panel content. */
  aside?: ReactNode;
}

export default function TabularPageLayout({
  children,
  aside,
  ...toolBoxProps
}: TabularPageLayoutProps) {
  return (
    <div className="flex h-full gap-4 p-4">
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <ToolBox {...toolBoxProps} />
        <div className="flex-1 min-h-0">{children}</div>
      </div>
      <aside className="w-[30%] shrink-0 overflow-hidden">{aside}</aside>
    </div>
  );
}
