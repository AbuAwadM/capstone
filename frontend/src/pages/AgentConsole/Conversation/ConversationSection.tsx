import type { Conversation, ConversationUpdate, Message } from "@/types/conversation";
import SidePanel from "@/components/ui/SidePanel";
import EmptySidePanel from "@/components/layout/TabularPageLayout/EmptySidePanel";
import ConversationHeader from "./ConversationHeader";
import ConversationComposer from "./ConversationComposer";
import ChatBody from "./ChatBody";
import BackButton from "./BackButton";

interface ConversationSectionProps {
  // null = nothing selected, or the URL names a conversation that doesn't exist (isMissing).
  conversation: Conversation | null;
  isMissing: boolean;
  messages: Message[]; // this conversation's, oldest first
  onUpdate: (changes: ConversationUpdate) => void;
  onSend: (text: string) => void;
  onBack: () => void;
}

// Header and composer keep their height; the chat in between scrolls.
function ConversationSection({
  conversation,
  isMissing,
  messages,
  onUpdate,
  onSend,
  onBack,
}: ConversationSectionProps) {
  if (isMissing) {
    return (
      <SidePanel
        header={
          <div className="flex items-center gap-2">
            <BackButton onClick={onBack} />
            <h2 className="text-lg font-semibold text-gray-900">Conversation not found</h2>
          </div>
        }
      >
        <p className="p-4 text-sm text-gray-500">
          This conversation doesn't exist or was removed. Pick another one from the inbox.
        </p>
      </SidePanel>
    );
  }

  if (!conversation) {
    return <EmptySidePanel message="Select a conversation from the inbox." />;
  }

  return (
    <SidePanel
      header={
        <ConversationHeader conversation={conversation} onUpdate={onUpdate} onBack={onBack} />
      }
    >
      <ChatBody conversationId={conversation.id} messages={messages} />
      {/* Remount per conversation so a half-typed reply doesn't follow you to another chat. */}
      <ConversationComposer
        key={conversation.id}
        customerName={conversation.customer.name}
        isClosed={conversation.status === "closed"}
        onSend={onSend}
      />
    </SidePanel>
  );
}

export default ConversationSection;
