import { useEffect, useRef } from "react";
import type { Message } from "@/api/conversations";
import { formatRelativeTime } from "@/utils/format";

function MessageBubble({
  message,
  sendAsCustomer,
}: {
  message: Message;
  sendAsCustomer: boolean;
}) {
  // Your own messages sit on the right: the shop's, or the customer's when you write as them.
  const isAgent = (message.sender === "agent") !== sendAsCustomer;

  return (
    <div className={`flex flex-col ${isAgent ? "items-end" : "items-start"}`}>
      <div
        dir="auto"
        className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${
          isAgent
            ? "bg-blue-500 text-white rounded-br-sm"
            : "bg-white text-gray-900 border border-gray-200 rounded-bl-sm"
        }`}
      >
        {message.text}
      </div>
      <span className="mt-0.5 text-xs text-gray-400">
        {formatRelativeTime(message.created_at)}
      </span>
    </div>
  );
}

interface ChatBodyProps {
  messages: Message[] | undefined; // oldest first; undefined = still loading
  error: string | null;
  /** You write as the customer (Test Customer), so their messages are yours. */
  sendAsCustomer?: boolean;
}

function ChatBody({ messages, error, sendAsCustomer = false }: ChatBodyProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view when a chat opens or a reply is sent.
  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages]);

  return (
    <div
      ref={scrollRef}
      className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-gray-50"
    >
      {error ? (
        <p className="text-center text-sm text-red-600">{error}</p>
      ) : messages === undefined ? (
        <p className="text-center text-sm text-gray-500">Loading messages...</p>
      ) : messages.length === 0 ? (
        <p className="text-center text-sm text-gray-500">No messages yet.</p>
      ) : (
        messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            sendAsCustomer={sendAsCustomer}
          />
        ))
      )}
    </div>
  );
}

export default ChatBody;
