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
  /** A change the server refused (e.g. switching mode), shown under the header. */
  actionError: string | null;
  draft: string;
  onDraftChange: (text: string) => void;
  onUpdate: (changes: ConversationUpdate) => void;
  onSend: (text: string) => void;
  aiDraft: string | null;
  onSendAiDraft: () => void;
  onEditAiDraft: () => void;
  /** Optional until the AI agent can write a new draft on the server. */
  onRegenerateAiDraft?: () => void;
  onDiscardAiDraft: () => void;
}

// Header and composer keep their height; the chat in between scrolls.
function ConversationSection({
  conversation,
  messages,
  messagesError,
  actionError,
  draft,
  onDraftChange,
  onUpdate,
  onSend,
  aiDraft,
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
      {actionError && (
        <p role="alert" className="shrink-0 border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">
          {actionError}
        </p>
      )}
      <ChatBody messages={messages} error={messagesError} />
      <ConversationComposer
        // ai_mode is kept while the AI is paused, so ai_paused decides first.
        mode={conversation.ai_paused ? "human" : conversation.ai_mode}
        text={draft}
        onTextChange={onDraftChange}
        onSend={onSend}
        aiDraft={aiDraft}
        onSendAiDraft={onSendAiDraft}
        onEditAiDraft={onEditAiDraft}
        onRegenerateAiDraft={onRegenerateAiDraft}
        onDiscardAiDraft={onDiscardAiDraft}
      />
    </div>
  );
}

export default ConversationSection;
