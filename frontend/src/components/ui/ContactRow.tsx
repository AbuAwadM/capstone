import type { Platform } from "@/types/conversation";
import Avatar from "@/components/ui/Avatar";
import PlatformBadge from "@/components/ui/PlatformBadge";

interface ContactRowProps {
  /** Falls back to the name's initials when missing. */
  profilePicture?: string | null;
  sender: string;
  time: string;
  platform: Platform;
  /** Conversation title, shown under the name. */
  title?: string;
  isSelected?: boolean;
  /** Without it the item is display-only (e.g. on the Orders panel): no hover, not focusable. */
  onClick?: () => void;
}

/** Avatar, name, channel badge and a time; clickable in the inbox, display-only elsewhere. */
function ContactRow({
  profilePicture,
  sender,
  time,
  platform,
  title,
  isSelected = false,
  onClick,
}: ContactRowProps) {
  const content = (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <Avatar name={sender} src={profilePicture} />
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span className="w-full text-sm font-medium text-gray-900 truncate">{sender}</span>
          {title && (
            <span className="w-full truncate text-xs text-gray-500">
              {title}
            </span>
          )}
          <PlatformBadge platform={platform} />
        </div>
      </div>
      <span className="shrink-0 self-start text-xs text-gray-500">{time}</span>
    </>
  );

  const layout =
    "flex w-full items-center justify-between gap-2 p-2 rounded-lg text-left";

  if (!onClick) return <div className={layout}>{content}</div>;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isSelected ? "true" : undefined}
      className={`${layout} focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
        isSelected ? "bg-blue-50" : "hover:bg-gray-100"
      }`}
    >
      {content}
    </button>
  );
}

export default ContactRow;
