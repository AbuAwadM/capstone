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
  messages: Message[] | undefined; // this conversation's, oldest first; undefined = loading
  messagesError: string | null;
  draft: string;
  onDraftChange: (text: string) => void;
  onUpdate: (changes: ConversationUpdate) => void;
  onSend: (text: string) => void;
  aiDraft: string | null;
  aiBusy: boolean;
  aiError: string;
  onSendAiDraft: () => void;
  onEditAiDraft: () => void;
  onRegenerateAiDraft: () => void;
  onDiscardAiDraft: () => void;
}

// Header and composer keep their height; the chat in between scrolls.
function ConversationSection({
  conversation,
  messages,
  messagesError,
  draft,
  onDraftChange,
  onUpdate,
  onSend,
  aiDraft,
  aiBusy,
  aiError,
  onSendAiDraft,
  onEditAiDraft,
  onRegenerateAiDraft,
  onDiscardAiDraft,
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
      <ChatBody
        messages={messages}
        error={messagesError}
        sendAsCustomer={conversation.platform === "test"}
      />
      <ConversationComposer
        // ai_mode is kept while the AI is paused, so ai_paused decides first.
        mode={conversation.ai_paused ? "human" : conversation.ai_mode}
        isPublicReply={conversation.is_comment}
        text={draft}
        onTextChange={onDraftChange}
        onSend={onSend}
        aiDraft={aiDraft}
        aiBusy={aiBusy}
        aiError={aiError}
        onSendAiDraft={onSendAiDraft}
        onEditAiDraft={onEditAiDraft}
        onRegenerateAiDraft={onRegenerateAiDraft}
        onDiscardAiDraft={onDiscardAiDraft}
        sendAsCustomer={conversation.platform === "test"}
      />
    </div>
  );
}

export default ConversationSection;
