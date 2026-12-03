import type {
  Conversation,
  ConversationUpdate,
  Message,
} from "@/api/conversations";
import ConversationHeader from "./ConversationHeader";
import ConversationComposer from "./ConversationComposer";
import ChatBody from "./ChatBody";

interface ConversationSectionProps {
  // null = nothing selected yet.
  conversation: Conversation | null;
  messages: Message[]; // this conversation's, oldest first
  onUpdate: (changes: ConversationUpdate) => void;
  onSend: (text: string) => void;
}

// Header and composer keep their height; the chat in between scrolls.
function ConversationSection({
  conversation,
  messages,
  onUpdate,
  onSend,
}: ConversationSectionProps) {
  if (!conversation) {
    return (
      <div className="col-span-2 flex items-center justify-center bg-white rounded-lg shadow p-4 text-sm text-gray-500">
        Select a conversation from the inbox.
      </div>
    );
  }

  return (
    <div className="col-span-2 flex flex-col min-h-0 bg-white rounded-lg shadow overflow-hidden">
      <ConversationHeader conversation={conversation} onUpdate={onUpdate} />
      <ChatBody messages={messages} />
      {/* Remount per conversation so a half-typed reply doesn't follow you to another chat. */}
      <ConversationComposer
        key={conversation.id}
        onSend={onSend}
      />
    </div>
  );
}

export default ConversationSection;
