import { useState } from "react";
import type { ConversationUpdate } from "@/types/conversation";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { CONVERSATION_PARAM } from "@/routes/paths";
import InboxSection from "./Inbox/InboxSection";
import InfoSection from "./Info/InfoSection";
import ConversationSection from "./Conversation/ConversationSection";
import { MOCK_CONVERSATIONS, MOCK_MESSAGES } from "@/data/mocks";

// Placeholder data — replace with the FastAPI endpoints (list, detail, update, send).
const INITIAL_CONVERSATIONS = MOCK_CONVERSATIONS;
const INITIAL_MESSAGES = MOCK_MESSAGES;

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

  // Master/detail: below lg the inbox and the chat take turns (Back clears the selection);
  // from lg they sit side by side, and from xl the customer info joins them.
  // CSS hides the inactive pane instead of unmounting it, so the inbox keeps its search and scroll.
  const hasSelection = selectedParam !== null;

  return (
    <div className="grid h-full grid-cols-1 grid-rows-1 gap-4 p-4 lg:grid-cols-[minmax(260px,1fr)_2fr] xl:grid-cols-[minmax(260px,1fr)_2fr_minmax(280px,1fr)]">
      <h1 className="sr-only">Agent Console</h1>
      <div className={`min-h-0 min-w-0 lg:block ${hasSelection ? "hidden" : "block"}`}>
        <InboxSection
          conversations={inboxConversations}
          selectedId={selectedConversation?.id ?? null}
          onSelect={(id) => setSelectedParam(String(id))}
        />
      </div>
      <div className={`min-h-0 min-w-0 lg:block ${hasSelection ? "block" : "hidden"}`}>
        <ConversationSection
          conversation={selectedConversation}
          isMissing={hasSelection && !selectedConversation}
          messages={selectedMessages}
          onUpdate={(changes) =>
            selectedConversation &&
            updateConversation(selectedConversation.id, changes)
          }
          onSend={(text) =>
            selectedConversation && sendMessage(selectedConversation.id, text)
          }
          onBack={() => setSelectedParam(null)}
        />
      </div>
      <div className="hidden min-h-0 min-w-0 xl:block">
        <InfoSection
          conversation={selectedConversation}
          conversations={inboxConversations}
        />
      </div>
    </div>
  );
}

export default AgentConsolePage;
