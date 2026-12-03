import { useState } from "react";
import type { Conversation } from "@/api/conversations";
import SearchBar from "@/components/ui/SearchBar";
import { formatRelativeTime, initialsAvatar } from "@/utils/format";
import InboxItem from "./InboxItem";

interface InboxSectionProps {
  conversations: Conversation[]; // newest activity first
  selectedId: number | null;
  onSelect: (conversationId: number) => void;
}

function InboxSection({
  conversations,
  selectedId,
  onSelect,
}: InboxSectionProps) {
  const [query, setQuery] = useState("");

  const search = query.trim().toLowerCase();
  const filteredConversations = conversations.filter(
    ({ customer, title }) =>
      customer.name.toLowerCase().includes(search) ||
      title.toLowerCase().includes(search),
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
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>

      <ul className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {filteredConversations.map((conversation) => (
          <li key={conversation.id}>
            <InboxItem
              profilePicture={
                conversation.customer.profile_picture_url ??
                initialsAvatar(conversation.customer.name)
              }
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
    </div>
  );
}

export default InboxSection;
