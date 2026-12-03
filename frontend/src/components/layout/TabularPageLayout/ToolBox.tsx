import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import Button from "@/components/ui/Button";
import SearchBar from "@/components/ui/SearchBar";
import DropDown, { type DropDownOption } from "@/components/ui/DropDown";

export type FilterValues = Record<string, string>;

export interface StatItem {
  label: string;
  value: ReactNode;
}

export interface FilterConfig {
  /** Key this filter writes to in `FilterValues`. */
  key: string;
  placeholder: string;
  options: DropDownOption[];
}

export interface ToolBoxProps {
  topic: string;
  /** Shows an "Add <topic without trailing s>" button. */
  onAdd?: () => void;
  stats?: StatItem[];
  filters?: FilterConfig[];
  /** Key the search bar writes to in `FilterValues`. */
  searchKey?: string;
  /** Defaults to "Search <topic>...". Say what's searchable when it's more than the name. */
  searchPlaceholder?: string;
  filterValues?: FilterValues;
  onFiltersChange?: (values: FilterValues) => void;
}

export default function ToolBox({
  topic,
  onAdd,
  stats = [],
  filters = [],
  searchKey = "query",
  searchPlaceholder,
  filterValues = {},
  onFiltersChange,
}: ToolBoxProps) {
  function updateFilter(key: string, value: string) {
    onFiltersChange?.({ ...filterValues, [key]: value });
  }

  return (
    <div className="flex flex-col gap-3 shrink-0">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{topic}</h1>
        {onAdd && (
          <Button size="medium" onClick={onAdd}>
            <Plus size={16} aria-hidden="true" />
            Add {topic.replace(/s$/i, "")}
          </Button>
        )}
      </div>
      {stats.length > 0 && (
        <dl className="flex flex-wrap items-center text-sm gap-x-4 gap-y-1">
          {stats.map((stat) => (
            <div key={stat.label} className="flex items-center gap-1.5">
              <dt className="font-medium text-gray-500">{stat.label}:</dt>
              <dd className="font-semibold text-gray-900">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <SearchBar
          className="w-full sm:flex-1 sm:w-auto sm:min-w-56"
          value={filterValues[searchKey] ?? ""}
          placeholder={searchPlaceholder ?? `Search ${topic.toLowerCase()}...`}
          onChange={(event) => updateFilter(searchKey, event.target.value)}
        />
        {filters.map((filter) => (
          <DropDown
            key={filter.key}
            className="flex-1 min-w-36 sm:flex-none sm:w-44"
            value={filterValues[filter.key] ?? ""}
            options={filter.options}
            placeholder={filter.placeholder}
            onChange={(value) => updateFilter(filter.key, value)}
          />
        ))}
      </div>
    </div>
  );
}
