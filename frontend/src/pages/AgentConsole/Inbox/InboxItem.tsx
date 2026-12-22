import type { ConversationPlatform, ConversationStatus } from "@/api/conversations";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import OptionBadge from "@/components/ui/OptionBadge";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";

interface InboxItemProps {
  profilePicture: string;
  sender: string;
  time: string;
  /** Left out for the AI Assistant pin, which isn't a customer chat. */
  platform?: ConversationPlatform;
  /** Conversation status (open, pending, closed), shown next to the platform. */
  status?: ConversationStatus;
  /** Adds a "Comment" label: a public comment on a post, not a private chat. */
  isComment?: boolean;
  isSelected?: boolean;
  /** Without it the item is display-only (e.g. on the Orders panel): no hover, not focusable. */
  onClick?: () => void;
}

function InboxItem({
  profilePicture,
  sender,
  time,
  platform,
  status,
  isComment = false,
  isSelected = false,
  onClick,
}: InboxItemProps) {
  const content = (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <Avatar name={sender} src={profilePicture} />
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span className="text-sm font-medium text-gray-900">{sender}</span>
          <div className="flex flex-wrap items-center gap-1">
            {platform && <PlatformBadge platform={platform} />}
            {isComment && <Badge>Comment</Badge>}
            {status && (
              <OptionBadge
                options={CONVERSATION_STATUS_OPTIONS}
                value={status}
              />
            )}
          </div>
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

export default InboxItem;
