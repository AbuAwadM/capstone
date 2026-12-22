import type { ReactNode } from "react";
import type { Conversation, ConversationStatus } from "@/api/conversations";
import ButtonGroup from "@/components/ui/ButtonGroup";
import SearchBar from "@/components/ui/SearchBar";
import { CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";
import { formatRelativeTime, initialsAvatar } from "@/utils/format";
import InboxItem from "./InboxItem";

interface InboxSectionProps {
  conversations: Conversation[]; // newest activity first
  isLoading: boolean;
  error: string | null;
  selectedId: number | null;
  onSelect: (conversationId: number) => void;
  query: string;
  onQueryChange: (query: string) => void;
  statusFilter: ConversationStatus | null; // null = all statuses
  onStatusFilterChange: (status: ConversationStatus | null) => void;
  /** Fixed items above the list (AI Assistant, Test Customer); search doesn't hide them. */
  pinned?: ReactNode;
}

function InboxSection({
  conversations,
  isLoading,
  error,
  selectedId,
  onSelect,
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  pinned,
}: InboxSectionProps) {
  const search = query.trim().toLowerCase();
  const filteredConversations = conversations.filter(
    ({ customer, status }) =>
      (statusFilter === null || status === statusFilter) &&
      customer.name.toLowerCase().includes(search),
  );

  return (
    <div className="flex flex-col min-h-0 bg-white rounded-lg shadow overflow-hidden">
      <header className="shrink-0 px-4 py-3 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Inbox</h2>
          <span className="text-xs text-gray-500">
            {conversations.length} conversations
          </span>
        </div>
        <SearchBar
          className="mt-3"
          value={query}
          placeholder="Search conversations..."
          onChange={(event) => onQueryChange(event.target.value)}
        />
        <ButtonGroup
          size="small"
          className="mt-3 w-full *:flex-1"
          buttons={[
            {
              label: "All",
              active: statusFilter === null,
              onClick: () => onStatusFilterChange(null),
            },
            ...CONVERSATION_STATUS_OPTIONS.map(({ value, label }) => ({
              label,
              active: statusFilter === value,
              onClick: () => onStatusFilterChange(value as ConversationStatus),
            })),
          ]}
        />
      </header>

      {pinned && (
        <ul className="shrink-0 space-y-1 border-b border-gray-200 p-2">
          {pinned}
        </ul>
      )}

      <ul className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {filteredConversations.map((conversation) => (
          <li key={conversation.id}>
            <InboxItem
              profilePicture={
                conversation.customer.profile_picture_url ??
                initialsAvatar(conversation.customer.name)
              }
              sender={conversation.customer.name}
              status={conversation.status}
              time={formatRelativeTime(conversation.last_message_at)}
              platform={conversation.platform}
              isComment={conversation.is_comment}
              isSelected={conversation.id === selectedId}
              onClick={() => onSelect(conversation.id)}
            />
          </li>
        ))}
        {isLoading && (
          <li className="p-2 text-sm text-gray-500">Loading conversations...</li>
        )}
        {!isLoading && error && (
          <li className="p-2 text-sm text-red-600">{error}</li>
        )}
        {!isLoading && !error && filteredConversations.length === 0 && (
          <li className="p-2 text-sm text-gray-500">No conversations found</li>
        )}
      </ul>
    </div>
  );
}

export default InboxSection;
