import type { FormEvent, KeyboardEvent } from "react";
import { Bot, SendHorizontal } from "lucide-react";
import type { AIMode } from "@/api/conversations";
import AiDraftCard from "./AiDraftCard";

/** Who replies: the AI (review_first / auto_send) or, when the AI is paused, only people. */
export type ComposerMode = AIMode | "human";

interface ConversationComposerProps {
  mode: ComposerMode;
  /** The conversation is a comment, so everyone can read the reply. */
  isPublicReply: boolean;
  text: string;
  onTextChange: (text: string) => void;
  onSend: (text: string) => void;
  /** Review First only: the AI's suggested reply, or null when there is none. */
  aiDraft: string | null;
  /** The AI is writing the draft now. */
  aiBusy: boolean;
  aiError: string;
  onSendAiDraft: () => void;
  onEditAiDraft: () => void;
  onRegenerateAiDraft: () => void;
  onDiscardAiDraft: () => void;
  /** Test Customer: you write as the customer, and the AI answers you. */
  sendAsCustomer?: boolean;
  /** Something else is attached (e.g. an image), so the text may be empty. */
  allowEmpty?: boolean;
}

function ConversationComposer({
  mode,
  isPublicReply,
  text,
  onTextChange,
  onSend,
  aiDraft,
  aiBusy,
  aiError,
  onSendAiDraft,
  onEditAiDraft,
  onRegenerateAiDraft,
  onDiscardAiDraft,
  sendAsCustomer = false,
  allowEmpty = false,
}: ConversationComposerProps) {
  const trimmed = text.trim();
  const canSend = trimmed !== "" || allowEmpty;

  // Auto-Send: the AI replies on its own, so there's nothing to type here.
  if (mode === "auto_send" && !sendAsCustomer) {
    return (
      <div className="shrink-0 border-t border-gray-200 px-4 py-3">
        <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3">
          <Bot size={20} className="shrink-0 text-violet-600" aria-hidden />
          <div>
            <p className="text-sm font-medium text-gray-900">
              Auto-Send mode
            </p>
            <p className="text-xs text-gray-500">
              The AI replies on its own. Switch to Human Mode to reply yourself.
            </p>
          </div>
        </div>
      </div>
    );
  }

  function submit() {
    if (canSend) onSend(trimmed);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  // Enter sends; Shift+Enter starts a new line.
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  }

  // Never for a comment (its reply is public) or when you write as the customer.
  const showAiDraft =
    mode === "review_first" && !isPublicReply && !sendAsCustomer;

  return (
    <div className="shrink-0 border-t border-gray-200 px-4 py-3">
      {showAiDraft && aiError && (
        <p role="alert" className="mb-2 text-xs text-red-700" dir="auto">
          {aiError}
        </p>
      )}
      {showAiDraft && aiBusy && (
        <p role="status" className="mb-2 text-xs text-violet-700">
          The AI is writing a draft…
        </p>
      )}
      {showAiDraft && !aiBusy && aiDraft && (
        <AiDraftCard
          text={aiDraft}
          onSend={onSendAiDraft}
          onEdit={onEditAiDraft}
          onRegenerate={onRegenerateAiDraft}
          onDiscard={onDiscardAiDraft}
        />
      )}
      {isPublicReply && (
        <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          Your reply is public: everyone can see it under the post.
        </p>
      )}
      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 rounded-2xl border border-gray-200 bg-white py-1.5 pl-4 pr-1.5 transition-shadow focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20"
      >
        <textarea
          dir="auto"
          rows={1}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="Reply"
          placeholder={
            sendAsCustomer ? "Write as the customer..." : "Type a message..."
          }
          className="field-sizing-content max-h-32 min-h-8 flex-1 resize-none bg-transparent py-1.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:bg-gray-200 disabled:text-gray-400"
        >
          <SendHorizontal size={16} aria-hidden />
        </button>
      </form>
      <p className="mt-1 px-1 text-xs text-gray-400">
        Enter to send · Shift + Enter for a new line
      </p>
    </div>
  );
}

export default ConversationComposer;
