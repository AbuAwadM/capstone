import type { ReactNode } from "react";

export interface Column<T> {
  /** Unique id for the column, used as the React key. */
  key: string;
  /** Text shown in the header cell. */
  header: string;
  /** What to show in this column's cell for a given row. */
  render: (row: T) => ReactNode;
  /** Extra classes for this column's cells, e.g. width or alignment. */
  className?: string;
  /** Hide the column below this breakpoint, to keep narrow screens readable. */
  hideBelow?: "sm" | "md" | "lg" | "xl" | "2xl";
}

// Full class names so Tailwind can find them.
const HIDE_BELOW = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
  "2xl": "hidden 2xl:table-cell",
};

// Clicks and keys on a control inside a row (a toggle, a link) belong to that control, not the row.
function fromControlInRow(event: React.SyntheticEvent): boolean {
  const control = (event.target as HTMLElement).closest("button, a, input, select, textarea, label");
  return control !== null && control !== event.currentTarget;
}

function cellClassName<T>(column: Column<T>): string {
  return `${column.className ?? ""} ${column.hideBelow ? HIDE_BELOW[column.hideBelow] : ""}`;
}

export interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  emptyMessage?: string;
  selectedRowId?: string | null;
  onRowClick?: (row: T) => void;
}

export default function Table<T>({
  columns,
  rows,
  getRowId,
  emptyMessage = "No data.",
  selectedRowId,
  onRowClick,
}: TableProps<T>) {
  return (
    <div className="h-full overflow-auto bg-white rounded-lg shadow">
      <table className="min-w-full text-sm text-left">
        <thead className="sticky top-0 z-10 text-gray-500 bg-gray-50">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`px-4 py-3 font-medium whitespace-nowrap ${cellClassName(column)}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-12 text-center text-gray-500"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const id = getRowId(row);
              const isSelected = id === selectedRowId;

              return (
                <tr
                  key={id}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-current={isSelected || undefined}
                  onClick={
                    onRowClick
                      ? (event) => {
                          if (!fromControlInRow(event)) onRowClick(row);
                        }
                      : undefined
                  }
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (fromControlInRow(event)) return;
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={`border-b border-gray-200 ${
                    onRowClick
                      ? "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                      : ""
                  } ${isSelected ? "bg-blue-50" : "hover:bg-gray-50"}`}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-4 py-3 text-gray-700 ${cellClassName(column)}`}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
