import type { ReactNode } from "react";

export interface ButtonGroupItem {
  label: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
}

interface ButtonGroupProps {
  buttons: ButtonGroupItem[];
  /** Accessible name for the group, e.g. "AI reply mode". */
  label?: string;
  size?: "small" | "medium";
  className?: string;
}

const sizeClasses = {
  small: "px-2.5 py-1 text-xs",
  medium: "px-3 py-1.5 text-sm",
};

/** A segmented control: a row of joined buttons where the active one is highlighted. */
function ButtonGroup({ buttons, label, size = "medium", className = "" }: ButtonGroupProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex gap-0.5 p-0.5 bg-white border border-gray-200 rounded-lg ${className}`}
    >
      {buttons.map((button, index) => (
        <button
          key={index}
          type="button"
          onClick={button.onClick}
          disabled={button.disabled}
          aria-pressed={button.active}
          className={`${sizeClasses[size]} whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${
            button.active ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          {button.label}
        </button>
      ))}
    </div>
  );
}

export default ButtonGroup;
