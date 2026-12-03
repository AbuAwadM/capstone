import type { ReactNode } from "react";
import { useModalDialog } from "@/hooks/useModalDialog";

interface DrawerProps {
  open: boolean;
  /** Accessible name for the drawer, e.g. "Navigation". */
  label: string;
  side?: "left" | "right";
  /** Tailwind width classes. */
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel that slides over the page from one edge, with a dimmed backdrop. Esc or a backdrop click closes it. */
export default function Drawer({
  open,
  label,
  side = "right",
  className = "w-full max-w-md",
  onClose,
  children,
}: DrawerProps) {
  const dialogRef = useModalDialog(open);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`fixed inset-y-0 m-0 h-dvh max-h-none p-0 bg-transparent backdrop:bg-black/40 ${
        side === "left" ? "left-0 mr-auto" : "right-0 ml-auto"
      } ${className}`}
    >
      {/* Only mount the content while open, so it starts fresh each time. */}
      {open && <div className="h-full bg-gray-100">{children}</div>}
    </dialog>
  );
}
