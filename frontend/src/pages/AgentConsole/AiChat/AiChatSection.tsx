import { useState, type ChangeEvent } from "react";
import { Bot } from "lucide-react";
import {
  askBusiness,
  readProductImage,
  type HistoryMessage,
  type ImageInput,
} from "@/api/ai";
import type { Message } from "@/api/conversations";
import ChatBody from "../Conversation/ChatBody";
import ConversationComposer from "../Conversation/ConversationComposer";

// The backend takes the last 10 messages, each up to 2000 characters.
const HISTORY_LIMIT = 10;
const HISTORY_MAX_CHARS = 2000;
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
  const [image, setImage] = useState<(ImageInput & { name: string }) | null>(
    null,
  );
  const [isReadingImage, setIsReadingImage] = useState(false);
  const [error, setError] = useState("");
  const [isThinking, setIsThinking] = useState(false);

  function newMessage(
    id: number,
    sender: Message["sender"],
    text: string,
  ): Message {
    return {
      id,
      conversation_id: 0,
      sender,
      text,
      created_at: new Date().toISOString(),
    };
  }

  async function attachImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be picked again
    if (!file) return;
    setIsReadingImage(true);
    setError("");
    setImage(null);
    try {
      setImage({ ...(await readProductImage(file)), name: file.name });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Invalid image");
    } finally {
      setIsReadingImage(false);
    }
  }

  async function send(text: string) {
    if (isThinking || isReadingImage) return;
    const before = messages;
    const history: HistoryMessage[] = before
      .slice(-HISTORY_LIMIT)
      .map((message) => ({
        role: message.sender === "agent" ? "user" : "assistant",
        content: message.text.slice(0, HISTORY_MAX_CHARS),
      }));
    const sentImage = image;
    const asked = [
      ...before,
      newMessage(before.length + 1, "agent", text || "[image message]"),
    ];
    setMessages(asked);
    setDraft("");
    setImage(null);
    setError("");
    setIsThinking(true);
    try {
      const result = await askBusiness(
        text,
        history,
        sentImage
          ? { mime_type: sentImage.mime_type, data: sentImage.data }
          : undefined,
      );
      // "reset" starts the chat over: the earlier messages are no longer context.
      const kept = result.action === "reset_chat" ? [] : asked;
      const reply = result.reply ?? "I can't answer that.";
      setMessages([...kept, newMessage(kept.length + 1, "customer", reply)]);
    } catch (error) {
      // Put the message back in the box, so it can be sent again.
      setMessages(before);
      setDraft((current) => current || text);
      setImage((current) => current ?? sentImage);
      setError(error instanceof Error ? error.message : "The AI didn't answer");
    } finally {
      setIsThinking(false);
    }
  }

  const shown = isThinking
    ? [...messages, newMessage(THINKING_ID, "customer", "Thinking...")]
    : messages;

  return (
    <div className="col-span-2 flex flex-col min-h-0 bg-white rounded-lg shadow overflow-hidden">
      <header className="shrink-0 flex items-center gap-2 px-4 py-3 border-b border-gray-200">
        <Bot size={20} className="text-violet-600" aria-hidden />
        <h2 className="text-lg font-semibold">AI Assistant</h2>
        <span className="text-xs text-gray-500">
          Ask about products, orders, customers and sales, or type "reset"
        </span>
      </header>
      <ChatBody messages={shown} error={null} />
      <div className="shrink-0 border-t border-gray-200 px-4 pt-3 text-sm">
        {error && (
          <p role="alert" dir="auto" className="mb-2 text-xs text-red-700">
            {error}
          </p>
        )}
        {image ? (
          <div className="flex items-center gap-3">
            <img
              alt="Selected product"
              className="size-12 rounded object-contain"
              src={`data:${image.mime_type};base64,${image.data}`}
            />
            <span className="min-w-0 flex-1 truncate">{image.name}</span>
            <button type="button" onClick={() => setImage(null)}>
              Remove / إزالة
            </button>
          </div>
        ) : (
          <label className="inline-block cursor-pointer rounded-lg border border-gray-200 px-3 py-2 focus-within:ring-2 focus-within:ring-blue-600">
            {isReadingImage ? "Loading…" : "Attach image / صورة"}
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp"
              disabled={isThinking || isReadingImage}
              onChange={attachImage}
            />
          </label>
        )}
      </div>
      <ConversationComposer
        mode="human"
        isPublicReply={false}
        text={draft}
        onTextChange={setDraft}
        onSend={send}
        allowEmpty={image !== null}
        aiDraft={null}
        aiBusy={false}
        aiError=""
        onSendAiDraft={() => {}}
        onEditAiDraft={() => {}}
        onRegenerateAiDraft={() => {}}
        onDiscardAiDraft={() => {}}
      />
    </div>
  );
}

export default AiChatSection;
