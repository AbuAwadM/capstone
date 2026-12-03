import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import Button from "@/components/ui/Button";

interface ConversationComposerProps {
  customerName: string;
  /** Closed chats can still be answered; the reply reopens them, so we say so up front. */
  isClosed: boolean;
  onSend: (text: string) => void;
}

function ConversationComposer({ customerName, isClosed, onSend }: ConversationComposerProps) {
  const [text, setText] = useState("");
  const trimmed = text.trim();
  const inputId = useId();
  const hintId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed) return;
    onSend(trimmed);
    setText("");
  }

  // Enter sends, Shift+Enter adds a line (bubbles keep line breaks). Skip while an IME is composing.
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="shrink-0 px-4 py-3 border-t border-gray-200">
      <label htmlFor={inputId} className="sr-only">
        Reply to {customerName}
      </label>
      <div className="flex items-end gap-2">
        <textarea
          id={inputId}
          rows={2}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-describedby={hintId}
          placeholder="Type a message..."
          className="flex-1 min-w-0 resize-none px-3 py-2 text-sm text-gray-900 bg-white border border-gray-200 rounded-lg placeholder:text-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <Button type="submit" size="medium" disabled={!trimmed}>
          Send
        </Button>
      </div>
      <p id={hintId} className="mt-1 text-xs text-gray-500">
        {isClosed && (
          <span className="font-medium text-gray-700">
            This conversation is closed — sending a reply reopens it.{" "}
          </span>
        )}
        Enter to send, Shift+Enter for a new line.
      </p>
    </form>
  );
}

export default ConversationComposer;
