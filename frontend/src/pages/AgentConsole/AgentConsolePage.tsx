import { useState } from "react";
import type {
  Conversation,
  ConversationStatus,
  ConversationUpdate,
  Message,
} from "@/api/conversations";
import dummyAiDrafts from "@/data/dummyAiDrafts.json";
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
// The AI's suggested reply per conversation (Review First), keyed by conversation id.
const INITIAL_AI_DRAFTS: Record<number, string> = Object.fromEntries(
  dummyAiDrafts.map((d) => [d.conversation_id, d.text]),
);
// Stand-ins for a regenerated draft until the AI endpoint exists.
const PLACEHOLDER_REGENERATED_DRAFTS = [
  "Thanks for your message! Let me check that for you and get back to you shortly.",
  "Happy to help! Could you share a few more details so I can sort this out for you?",
  "Thank you for your patience. I'm looking into this now and will update you soon.",
];

function AgentConsolePage() {
  const [conversations, setConversations] = useState(INITIAL_CONVERSATIONS);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [aiDrafts, setAiDrafts] = useState(INITIAL_AI_DRAFTS);
  const [inboxQuery, setInboxQuery] = useState("");
  const [inboxStatusFilter, setInboxStatusFilter] =
    useState<ConversationStatus | null>(null);
  // The half-typed reply, tagged with its conversation so it doesn't follow you to another chat.
  const [draft, setDraft] = useState<{ conversationId: number; text: string }>({
    conversationId: -1,
    text: "",
  });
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
  const draftText =
    selectedConversation && draft.conversationId === selectedConversation.id
      ? draft.text
      : "";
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

  function removeAiDraft(conversationId: number) {
    setAiDrafts((current) => {
      const next = { ...current };
      delete next[conversationId];
      return next;
    });
  }

  // TODO: ask the AI for a new draft; for now it cycles through placeholder replies.
  function regenerateAiDraft(conversationId: number) {
    setAiDrafts((current) => {
      const index = PLACEHOLDER_REGENERATED_DRAFTS.indexOf(
        current[conversationId],
      );
      const next =
        PLACEHOLDER_REGENERATED_DRAFTS[
          (index + 1) % PLACEHOLDER_REGENERATED_DRAFTS.length
        ];
      return { ...current, [conversationId]: next };
    });
  }

  // TODO: POST /api/conversations/{id}/messages; the server will set the id and time.
  function sendMessage(conversationId: number, text: string) {
    setDraft({ conversationId, text: "" });
    // Once anyone replies, the AI's draft answers a message that's already been answered.
    removeAiDraft(conversationId);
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
        query={inboxQuery}
        onQueryChange={setInboxQuery}
        statusFilter={inboxStatusFilter}
        onStatusFilterChange={setInboxStatusFilter}
      />
      <ConversationSection
        conversation={selectedConversation}
        messages={selectedMessages}
        draft={draftText}
        onDraftChange={(text) =>
          selectedConversation &&
          setDraft({ conversationId: selectedConversation.id, text })
        }
        onUpdate={(changes) =>
          selectedConversation &&
          updateConversation(selectedConversation.id, changes)
        }
        onSend={(text) =>
          selectedConversation && sendMessage(selectedConversation.id, text)
        }
        aiDraft={
          selectedConversation
            ? (aiDrafts[selectedConversation.id] ?? null)
            : null
        }
        onSendAiDraft={() =>
          selectedConversation &&
          sendMessage(
            selectedConversation.id,
            aiDrafts[selectedConversation.id],
          )
        }
        onEditAiDraft={() => {
          if (!selectedConversation) return;
          setDraft({
            conversationId: selectedConversation.id,
            text: aiDrafts[selectedConversation.id],
          });
          removeAiDraft(selectedConversation.id);
        }}
        onRegenerateAiDraft={() =>
          selectedConversation && regenerateAiDraft(selectedConversation.id)
        }
        onDiscardAiDraft={() =>
          selectedConversation && removeAiDraft(selectedConversation.id)
        }
      />
      <InfoSection />
    </div>
  );
}

export default AgentConsolePage;
