import { Link } from "react-router";
import type { Conversation } from "@/api/conversations";
import { conversationPath } from "@/routes/paths";
import OptionBadge from "@/components/ui/OptionBadge";
import Badge from "@/components/ui/Badge";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";
import { formatRelativeTime } from "@/utils/format";

interface CustomerConversationListProps {
  conversations: Conversation[]; // newest first
}

function CustomerConversationList({
  conversations,
}: CustomerConversationListProps) {
  return (
    <section className="px-4 py-3">
      <h3 className="text-sm font-semibold text-gray-700 mb-2">
        Conversation history
      </h3>
      {conversations.length === 0 ? (
        <p className="text-sm text-gray-500">No conversations yet.</p>
      ) : (
        // -mx-2 + px-2: the hover background reaches past the text without shifting it.
        <ul className="-mx-2 space-y-1">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <Link
                to={conversationPath(conversation.id)}
                className="block rounded-lg px-2 py-1.5 text-sm hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-gray-900">{conversation.title}</p>
                  <span className="shrink-0 text-xs text-gray-500">
                    {formatRelativeTime(conversation.last_message_at)}
                  </span>
                </div>
                <div className="mt-1 flex gap-1.5">
                  <PlatformBadge platform={conversation.platform} />
                  {conversation.is_comment && <Badge>Comment</Badge>}
                  <OptionBadge
                    options={CONVERSATION_STATUS_OPTIONS}
                    value={conversation.status}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default CustomerConversationList;
