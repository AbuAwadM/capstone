import { useEffect, useRef } from "react";

/**
 * Opens and closes a native <dialog> as a modal to match `open`.
 * The browser then handles focus trapping, Esc and making the page behind it inert.
 */
export function useModalDialog(open: boolean) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return dialogRef;
}
