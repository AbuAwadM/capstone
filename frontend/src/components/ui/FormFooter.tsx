import type { ReactNode } from "react";
import Button from "@/components/ui/Button";

interface FormFooterProps {
  submitLabel: string;
  onReset: () => void;
  /** Disables Reset and Save, e.g. while nothing has changed. */
  disabled?: boolean;
  /** Validation or save error, announced to screen readers. */
  error?: string | null;
  /** A destructive action (Delete, Cancel invite). Placed apart on the left so it's harder to hit by mistake. */
  danger?: ReactNode;
  /** A short status line on the left, e.g. "Changes saved." Announced politely, apart from errors. */
  status?: ReactNode;
}

/** Pinned footer for side-panel forms: error message, then [danger] ... [Reset] [Save]. Place inside the <form>. */
export default function FormFooter({
  submitLabel,
  onReset,
  disabled = false,
  error,
  danger,
  status,
}: FormFooterProps) {
  return (
    <div className="px-4 py-3 border-t border-gray-200 shrink-0">
      {error && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {danger}
        {status !== undefined && (
          <p role="status" className="text-sm text-gray-500">
            {status}
          </p>
        )}
        <div className="flex gap-2 ml-auto">
          <Button color="clear" onClick={onReset} disabled={disabled}>
            Reset
          </Button>
          <Button type="submit" disabled={disabled}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
