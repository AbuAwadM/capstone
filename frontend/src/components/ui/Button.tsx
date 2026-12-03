import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "small" | "medium" | "large";
  color?: "primary" | "danger" | "clear";
}

const sizeClasses = {
  small: "h-8 px-3 gap-1.5 text-sm rounded-md",
  medium: "h-10 px-4 gap-2 text-sm rounded-lg",
  large: "h-12 px-6 gap-2.5 text-base rounded-lg",
};

// 600 shades keep white text above the WCAG AA 4.5:1 contrast ratio.
const colorClasses = {
  primary: "border-transparent bg-blue-600 text-white hover:bg-blue-700",
  danger: "border-transparent bg-red-600 text-white hover:bg-red-700",
  clear: "border-gray-300 bg-white text-gray-800 hover:bg-gray-100",
};

/** Defaults to type="button" so it never submits a form by accident; pass type="submit" when it should. */
function Button({
  size = "small",
  color = "primary",
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${sizeClasses[size]} ${colorClasses[color]} inline-flex items-center justify-center whitespace-nowrap border font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export default Button;
