import { useState } from "react";
import { Bot } from "lucide-react";
import {
  AI_HISTORY_LIMIT,
  AI_HISTORY_MAX_CHARS,
  askAiAssistant,
  type AiHistoryItem,
} from "@/api/ai";
import type { Message } from "@/api/conversations";
import ChatBody from "../Conversation/ChatBody";
import ConversationComposer from "../Conversation/ConversationComposer";

// Shown in the chat while the AI thinks.
const THINKING_ID = -1;

/**
 * The admin's chat with the AI Assistant (POST /api/ai/ask).
 * The history lives only in this page's memory: the AI contract wants it gone
 * on logout, and it never mixes with customer chats.
 */
function AiChatSection() {
  // Reuses the console's chat bubbles: you on the right ("agent"), the AI on the left.
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [isThinking, setIsThinking] = useState(false);

  function add(sender: Message["sender"], text: string) {
    setMessages((current) => [
      ...current,
      {
        id: current.length + 1,
        conversation_id: 0,
        sender,
        text,
        created_at: new Date().toISOString(),
      },
    ]);
  }

  async function send(text: string) {
    if (isThinking) return;
    const history: AiHistoryItem[] = messages
      .slice(-AI_HISTORY_LIMIT)
      .map((message) => ({
        role: message.sender === "agent" ? "user" : "assistant",
        content: message.text.slice(0, AI_HISTORY_MAX_CHARS),
      }));
    add("agent", text);
    setDraft("");
    setIsThinking(true);
    try {
      add("customer", await askAiAssistant(text, history));
    } catch (error) {
      add(
        "customer",
        `⚠️ ${error instanceof Error ? error.message : "The AI didn't answer"}`,
      );
    } finally {
      setIsThinking(false);
    }
  }

  const shown = isThinking
    ? [
        ...messages,
        {
          id: THINKING_ID,
          conversation_id: 0,
          sender: "customer" as const,
          text: "Thinking...",
          created_at: new Date().toISOString(),
        },
      ]
    : messages;

  return (
    <div className="col-span-2 flex flex-col min-h-0 bg-white rounded-lg shadow overflow-hidden">
      <header className="shrink-0 flex items-center gap-2 px-4 py-3 border-b border-gray-200">
        <Bot size={20} className="text-violet-600" aria-hidden />
        <h2 className="text-lg font-semibold">AI Assistant</h2>
        <span className="text-xs text-gray-500">
          Ask about products, orders, customers and sales
        </span>
      </header>
      <ChatBody messages={shown} error={null} />
      <ConversationComposer
        mode="human"
        isPublicReply={false}
        text={draft}
        onTextChange={setDraft}
        onSend={send}
        aiDraft={null}
        onSendAiDraft={() => {}}
        onEditAiDraft={() => {}}
        onRegenerateAiDraft={() => {}}
        onDiscardAiDraft={() => {}}
      />
    </div>
  );
}

export default AiChatSection;
