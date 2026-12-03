import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import styles from "./TabularPageLayout.module.css";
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
  /** Label for the add button. Defaults to "Add <topic without trailing s>". */
  addLabel?: string;
  onAdd?: () => void;
  /** Show the "+" icon on the add button. Defaults to true. */
  showAddIcon?: boolean;
  stats?: StatItem[];
  filters?: FilterConfig[];
  /** Key the search bar writes to in `FilterValues`. */
  searchKey?: string;
  filterValues?: FilterValues;
  onFiltersChange?: (values: FilterValues) => void;
}

export default function ToolBox({
  topic,
  addLabel,
  onAdd,
  showAddIcon = true,
  stats = [],
  filters = [],
  searchKey = "query",
  filterValues = {},
  onFiltersChange,
}: ToolBoxProps) {
  function updateFilter(key: string, value: string) {
    onFiltersChange?.({ ...filterValues, [key]: value });
  }

  return (
    <div className={styles.toolbox}>
      <div className={styles.heading}>
        <h1>{topic}</h1>
        {onAdd && (
          <Button type="button" size="medium" onClick={onAdd}>
            <span className="flex items-center gap-2">
              {showAddIcon && <Plus size={16} aria-hidden="true" />}
              {addLabel ?? `Add ${topic.replace(/s$/i, "")}`}
            </span>
          </Button>
        )}
      </div>
      {stats.length > 0 && (
        <div className={styles.stats}>
          {stats.map((stat) => (
            <span key={stat.label}>
              {stat.label}: <span>{stat.value}</span>
            </span>
          ))}
        </div>
      )}
      <div className={styles.filters}>
        <SearchBar
          className={styles.searchBar}
          value={filterValues[searchKey] ?? ""}
          placeholder={`Search ${topic.toLowerCase()}...`}
          onChange={(event) => updateFilter(searchKey, event.target.value)}
        />
        {filters.map((filter) => (
          <DropDown
            key={filter.key}
            className={styles.dropDown}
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
