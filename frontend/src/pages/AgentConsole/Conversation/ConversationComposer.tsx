import { useState, type FormEvent } from "react";

interface ConversationComposerProps {
  /** A resolved conversation can't be replied to until it's reopened. */
  disabled?: boolean;
  onSend: (text: string) => void;
}

function ConversationComposer({
  disabled = false,
  onSend,
}: ConversationComposerProps) {
  const [text, setText] = useState("");
  const trimmed = text.trim();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 flex items-center gap-2 px-4 py-3 border-t border-gray-200"
    >
      <input
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={disabled}
        aria-label="Reply"
        placeholder={
          disabled ? "Reopen the conversation to reply" : "Type a message..."
        }
        className="flex-1 px-3 py-2 text-sm text-gray-900 bg-white border border-gray-200 rounded-lg placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-gray-50"
      />
      <button
        type="submit"
        disabled={disabled || !trimmed}
        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none"
      >
        Send
      </button>
    </form>
  );
}

export default ConversationComposer;
