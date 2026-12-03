import { Fragment, useEffect, useRef } from "react";
import type { Message } from "@/types/conversation";
import { formatDate } from "@/utils/format";

/** "Today", "Yesterday" or "Nov 20, 2026", for the line between days. */
function dayLabel(date: Date): string {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return formatDate(date.toISOString());
}

function MessageBubble({ message }: { message: Message }) {
  // The shop's replies sit on the right, the customer's on the left.
  const isAgent = message.sender === "agent";
  const date = new Date(message.created_at);

  return (
    <div className={`flex flex-col ${isAgent ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[75%] px-3 py-2 rounded-lg text-sm whitespace-pre-wrap break-words ${
          isAgent
            ? "bg-blue-600 text-white"
            : "bg-white text-gray-900 border border-gray-200"
        }`}
      >
        {message.text}
      </div>
      {/* Time of day only (the day is in the separator); the full date is in the tooltip. */}
      <time
        dateTime={message.created_at}
        title={date.toLocaleString()}
        className="mt-0.5 text-xs text-gray-500"
      >
        {date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
      </time>
    </div>
  );
}

interface ChatBodyProps {
  conversationId: number;
  messages: Message[]; // oldest first
}

function ChatBody({ conversationId, messages }: ChatBodyProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Jump to the newest message when a chat opens or a message is added — but not on every
  // re-render (e.g. switching the AI mode), which would yank the agent away from older messages.
  const messageCount = messages.length;
  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [conversationId, messageCount]);

  return (
    <div
      ref={scrollRef}
      role="log"
      aria-live="polite"
      aria-label="Messages"
      className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-gray-50"
    >
      {messages.length === 0 ? (
        <p className="text-center text-sm text-gray-500">No messages yet.</p>
      ) : (
        messages.map((message, index) => {
          const day = new Date(message.created_at).toDateString();
          const previous = messages[index - 1];
          const isNewDay = !previous || new Date(previous.created_at).toDateString() !== day;
          return (
            <Fragment key={message.id}>
              {isNewDay && (
                <p className="flex items-center gap-3 text-xs font-medium text-gray-500 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">
                  {dayLabel(new Date(message.created_at))}
                </p>
              )}
              <MessageBubble message={message} />
            </Fragment>
          );
        })
      )}
    </div>
  );
}

export default ChatBody;
