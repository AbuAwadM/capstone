import { useEffect, useRef } from "react";
import { Bot, CircleAlert } from "lucide-react";
import type { Message } from "@/api/conversations";
import { formatRelativeTime } from "@/utils/format";

const BUBBLE_CLASSES: Record<Message["sender"], string> = {
  customer: "bg-white text-gray-900 border border-gray-200 rounded-bl-sm",
  agent: "bg-blue-500 text-white rounded-br-sm",
  ai: "bg-violet-600 text-white rounded-br-sm",
};

/** Under a reply: whether it reached the customer. */
function DeliveryStatus({ message }: { message: Message }) {
  if (message.status === "pending") {
    return <span className="text-xs text-gray-400">Sending...</span>;
  }
  if (message.status === "failed") {
    return (
      <span className="flex items-center gap-1 text-xs text-red-600">
        <CircleAlert size={12} aria-hidden />
        Not delivered{message.error ? `: ${message.error}` : ""}
      </span>
    );
  }
  return null;
}

function MessageBubble({ message }: { message: Message }) {
  // The shop's replies (people and AI) sit on the right, the customer's on the left.
  const isReply = message.sender !== "customer";

  return (
    <div className={`flex flex-col ${isReply ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${
          BUBBLE_CLASSES[message.sender]
        } ${message.status === "failed" ? "opacity-70" : ""}`}
      >
        {message.text}
      </div>
      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-400">
        {message.sender === "ai" && (
          <span className="flex items-center gap-0.5 font-medium text-violet-600">
            <Bot size={12} aria-hidden />
            AI
          </span>
        )}
        {formatRelativeTime(message.created_at)}
      </span>
      <DeliveryStatus message={message} />
    </div>
  );
}

interface ChatBodyProps {
  messages: Message[] | undefined; // oldest first; undefined = still loading
  error: string | null;
}

function ChatBody({ messages, error }: ChatBodyProps) {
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
          <MessageBubble key={message.id} message={message} />
        ))
      )}
    </div>
  );
}

export default ChatBody;
