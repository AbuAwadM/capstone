import { ChevronDown } from "lucide-react";

export interface DropDownOption<V extends string = string> {
  value: V;
  label: string;
}

interface DropDownProps<V extends string> {
  /** "" shows the placeholder. */
  value: V | "";
  options: DropDownOption<V>[];
  placeholder?: string;
  /** Pass the id from FormField so its visible label names the select; otherwise the placeholder does. */
  id?: string;
  "aria-describedby"?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  onChange: (value: V) => void;
}

function DropDown<V extends string = string>({
  value,
  options,
  placeholder = "Select",
  id,
  "aria-describedby": describedBy,
  disabled = false,
  invalid,
  className = "",
  onChange,
}: DropDownProps<V>) {
  return (
    <div className={`relative ${className}`}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-label={id ? undefined : placeholder}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        // Every non-placeholder option is one of `options`, so the value is a V (or "" to clear).
        onChange={(event) => onChange(event.target.value as V)}
        className={`w-full py-2 pl-3 pr-9 text-sm bg-white border border-gray-200 rounded-lg appearance-none cursor-pointer truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${
          value === "" ? "text-gray-500" : "text-gray-900"
        }`}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value} className="text-gray-900">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={18}
        strokeWidth={1.5}
        aria-hidden="true"
        className="absolute text-gray-400 -translate-y-1/2 pointer-events-none right-3 top-1/2"
      />
    </div>
  );
}

export default DropDown;
