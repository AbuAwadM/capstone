import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyFieldProps {
  label: string;
  value: string;
}

type CopyResult = "copied" | "failed" | null;

// Read-only value the admin pastes somewhere else, e.g. a webhook URL into the Meta app.
function CopyField({ label, value }: CopyFieldProps) {
  const [result, setResult] = useState<CopyResult>(null);
  const timeoutRef = useRef<number | undefined>(undefined);

  // Don't let a pending "clear the message" timer fire after the field is gone.
  useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      // No clipboard permission, or not a secure context.
      setResult("failed");
    }
    window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => setResult(null), 2000);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <div className="flex items-center gap-2 py-1 pl-3 pr-1 text-sm border border-gray-200 rounded-lg bg-gray-50">
        <code className="flex-1 min-w-0 text-gray-700 truncate" title={value}>
          {value}
        </code>
        {result === "failed" && <span className="text-xs text-red-600">Couldn't copy</span>}
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${label.toLowerCase()}`}
          className="p-1.5 text-gray-500 rounded-md hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {result === "copied" ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
        </button>
        <span role="status" className="sr-only">
          {result === "copied" ? "Copied" : result === "failed" ? "Couldn't copy" : ""}
        </span>
      </div>
    </div>
  );
}

export default CopyField;
