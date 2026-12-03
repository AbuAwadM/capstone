import { ArrowLeft } from "lucide-react";

/** Back to the inbox on narrow screens, where the inbox and the chat take turns. Hidden from lg up. */
function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back to inbox"
      className="shrink-0 -ml-1 p-1.5 text-gray-700 rounded-md hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:hidden"
    >
      <ArrowLeft size={20} aria-hidden="true" />
    </button>
  );
}

export default BackButton;
