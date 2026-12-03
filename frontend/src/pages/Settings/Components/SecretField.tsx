import { useId, useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import Button from "@/components/ui/Button";
import { inputClassName } from "@/components/ui/FormField";
import type { Secret } from "@/types/settings";

interface SecretFieldProps {
  label: string;
  secret: Secret;
  placeholder?: string;
  hint?: string;
  invalid?: boolean;
  onChange: (secret: Secret) => void;
}

// A saved secret is never shown again: the field only says it's saved and offers Replace.
// A new one is typed into a password box with a show/hide switch, then sent once on save.
function SecretField({ label, secret, placeholder, hint, invalid, onChange }: SecretFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const [replacing, setReplacing] = useState(false);
  const [visible, setVisible] = useState(false);
  const showInput = !secret.isSet || replacing;

  return (
    <div className="flex flex-col gap-1.5">
      {/* A real <label> only while there's an input to name; in Saved mode it's a plain heading. */}
      {showInput ? (
        <label htmlFor={id} className="text-sm font-medium text-gray-700">
          {label}
        </label>
      ) : (
        <span className="text-sm font-medium text-gray-700">
          {label}
        </span>
      )}
      {showInput ? (
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              id={id}
              type={visible ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              // Clicking Replace moves straight into the new box.
              autoFocus={replacing}
              value={secret.value}
              placeholder={placeholder}
              aria-describedby={hintId}
              aria-invalid={invalid || undefined}
              onChange={(event) => onChange({ ...secret, value: event.target.value })}
              className={`${inputClassName} pr-10 font-mono`}
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
              className="absolute p-1 text-gray-500 -translate-y-1/2 rounded right-2 top-1/2 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          {replacing && (
            <Button
              color="clear"
              size="medium"
              onClick={() => {
                setReplacing(false);
                onChange({ ...secret, value: "" });
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50">
          <span className="flex items-center gap-2 text-gray-600">
            <KeyRound size={16} strokeWidth={1.5} aria-hidden="true" />
            Saved
          </span>
          <Button
            color="clear"
            aria-label={`Replace ${label.toLowerCase()}`}
            aria-describedby={hintId}
            onClick={() => setReplacing(true)}
          >
            Replace
          </Button>
        </div>
      )}
      {hint && (
        <p id={hintId} className="text-xs text-gray-500">
          {hint}
        </p>
      )}
    </div>
  );
}

export default SecretField;
