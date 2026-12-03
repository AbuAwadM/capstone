import { useEffect, useRef, useState } from "react";
import type { Conversation, ConversationStatus } from "@/types/conversation";
import ButtonGroup from "@/components/ui/ButtonGroup";
import ContactRow from "@/components/ui/ContactRow";
import SearchBar from "@/components/ui/SearchBar";
import SidePanel from "@/components/ui/SidePanel";
import { CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";
import { formatRelativeTime } from "@/utils/format";
import { matchesSearch } from "@/utils/search";

type StatusFilter = ConversationStatus | "all";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  ...CONVERSATION_STATUS_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  })),
];

interface InboxSectionProps {
  conversations: Conversation[]; // newest activity first
  selectedId: number | null;
  onSelect: (conversationId: number) => void;
}

function InboxSection({ conversations, selectedId, onSelect }: InboxSectionProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const listRef = useRef<HTMLUListElement>(null);

  const filteredConversations = conversations.filter(
    (conversation) =>
      (status === "all" || conversation.status === status) &&
      matchesSearch(query, conversation.customer.name, conversation.title),
  );
  const isFiltered = query.trim() !== "" || status !== "all";

  // A deep link (?conversation=12) may point below the fold; bring that row into view.
  // "nearest" does nothing when it's already visible, so clicking a row doesn't jump the list.
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  return (
    <SidePanel
      header={
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-gray-900">Inbox</h2>
            <span className="text-xs text-gray-500" aria-live="polite">
              {isFiltered
                ? `${filteredConversations.length} of ${conversations.length}`
                : `${conversations.length} conversations`}
            </span>
          </div>
          <SearchBar
            className="mt-3"
            value={query}
            placeholder="Search conversations..."
            onChange={(event) => setQuery(event.target.value)}
          />
          <ButtonGroup
            className="mt-2"
            size="small"
            label="Filter by status"
            buttons={STATUS_FILTERS.map((filter) => ({
              label: filter.label,
              active: status === filter.value,
              onClick: () => setStatus(filter.value),
            }))}
          />
        </>
      }
    >
      <ul ref={listRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {filteredConversations.map((conversation) => (
          <li key={conversation.id}>
            <ContactRow
              profilePicture={conversation.customer.profile_picture_url}
              sender={conversation.customer.name}
              title={conversation.title}
              time={formatRelativeTime(conversation.last_message_at)}
              platform={conversation.platform}
              isSelected={conversation.id === selectedId}
              onClick={() => onSelect(conversation.id)}
            />
          </li>
        ))}
        {filteredConversations.length === 0 && (
          <li className="p-2 text-sm text-gray-500">No conversations found</li>
        )}
      </ul>
    </SidePanel>
  );
}

export default InboxSection;
