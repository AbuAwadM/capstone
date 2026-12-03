import { useId } from "react";

/** Shared look for text inputs, number inputs and textareas in side-panel forms. */
export const inputClassName =
  "w-full px-3 py-2 text-sm text-gray-900 bg-white border border-gray-200 rounded-lg placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600";

interface FormFieldProps {
  label: string;
  hint?: string;
  className?: string;
  children: (id: string, hintId: string | undefined) => React.ReactNode;
}

// Label + input + optional hint, with the ids wired up for screen readers.
function FormField({ label, hint, className = "", children }: FormFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <p id={hintId} className="text-xs text-gray-500">
          {hint}
        </p>
      )}
    </div>
  );
}

export default FormField;
