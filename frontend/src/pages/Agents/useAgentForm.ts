import { useEffect, useState } from "react";

/** A validation message and the field to mark aria-invalid. */
export interface AgentFormError<T> {
  message: string;
  field?: keyof T;
}

/**
 * Form state shared by the human and AI agent forms: the values being edited, whether they
 * differ from `initial`, and the last validation error. `initial` is worked out from the agent
 * on every render, so after a save the form counts as clean again.
 */
export function useAgentForm<T extends object>(
  initial: T,
  // Tells the page whether there are unsaved edits, so it can ask before switching agents.
  onDirtyChange: (dirty: boolean) => void,
) {
  const [form, setForm] = useState<T>(initial);
  const [error, setError] = useState<AgentFormError<T> | null>(null);
  const isDirty = JSON.stringify(form) !== JSON.stringify(initial);

  useEffect(() => {
    onDirtyChange(isDirty);
    // A closed form has nothing left to lose.
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  function updateField<K extends keyof T>(field: K, value: T[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  function reset() {
    setForm(initial);
    setError(null);
  }

  return { form, setForm, isDirty, error, setError, updateField, reset };
}
