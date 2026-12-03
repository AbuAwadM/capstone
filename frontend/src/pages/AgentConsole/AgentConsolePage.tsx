import { useState } from "react";
import type {
  Conversation,
  ConversationUpdate,
  Message,
} from "@/api/conversations";
import dummyConversations from "@/data/dummyConversations.json";
import dummyMessages from "@/data/dummyMessages.json";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { CONVERSATION_PARAM } from "@/routes/paths";
import InboxSection from "./Inbox/InboxSection";
import InfoSection from "./Info/InfoSection";
import ConversationSection from "./Conversation/ConversationSection";

// Placeholder data — replace with the FastAPI endpoints (list, detail, update, send).
const INITIAL_CONVERSATIONS = dummyConversations as Conversation[];
const INITIAL_MESSAGES = dummyMessages as Message[];

function AgentConsolePage() {
  const [conversations, setConversations] = useState(INITIAL_CONVERSATIONS);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  // The open conversation lives in the URL (?conversation=3), so the Customers page can link to it.
  const [selectedParam, setSelectedParam] =
    useSearchParamState(CONVERSATION_PARAM);

  const selectedConversation =
    conversations.find((c) => String(c.id) === selectedParam) ?? null;
  const selectedMessages = selectedConversation
    ? messages
        .filter((m) => m.conversation_id === selectedConversation.id)
        .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
    : [];
  const inboxConversations = conversations.toSorted((a, b) =>
    b.last_message_at.localeCompare(a.last_message_at),
  );

  // TODO: PATCH /api/conversations/{id}; for now it only updates the page.
  function updateConversation(
    conversationId: number,
    changes: ConversationUpdate,
  ) {
    setConversations((current) =>
      current.map((c) => (c.id === conversationId ? { ...c, ...changes } : c)),
    );
  }

  // TODO: POST /api/conversations/{id}/messages; the server will set the id and time.
  function sendMessage(conversationId: number, text: string) {
    const createdAt = new Date().toISOString();
    setMessages((current) => [
      ...current,
      {
        id: Math.max(0, ...current.map((m) => m.id)) + 1,
        conversation_id: conversationId,
        sender: "agent",
        text,
        created_at: createdAt,
      },
    ]);
    // A reply moves the conversation to the top of the inbox, and reopens it if it was closed.
    setConversations((current) =>
      current.map((c) =>
        c.id === conversationId
          ? { ...c, last_message_at: createdAt, status: "open" }
          : c,
      ),
    );
  }

  return (
    <div className="grid h-full grid-cols-4 grid-rows-1 gap-4 p-4">
      <InboxSection
        conversations={inboxConversations}
        selectedId={selectedConversation?.id ?? null}
        onSelect={(id) => setSelectedParam(String(id))}
      />
      <ConversationSection
        conversation={selectedConversation}
        messages={selectedMessages}
        onUpdate={(changes) =>
          selectedConversation &&
          updateConversation(selectedConversation.id, changes)
        }
        onSend={(text) =>
          selectedConversation && sendMessage(selectedConversation.id, text)
        }
      />
      <InfoSection />
    </div>
  );
}

export default AgentConsolePage;
