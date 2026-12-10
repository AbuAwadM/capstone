import { useEffect, useState } from "react";
import {
  fetchConversation,
  fetchConversations,
  type Conversation,
  type ConversationStatus,
  type ConversationUpdate,
  type Message,
} from "@/api/conversations";
import dummyAiDrafts from "@/data/dummyAiDrafts.json";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { CONVERSATION_PARAM } from "@/routes/paths";
import InboxSection from "./Inbox/InboxSection";
import InfoSection from "./Info/InfoSection";
import ConversationSection from "./Conversation/ConversationSection";

// Placeholder data — replace with the FastAPI endpoints (update, send).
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
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Each opened conversation's messages, keyed by conversation id.
  // A missing entry means they haven't loaded yet.
  const [messagesByConversation, setMessagesByConversation] = useState<
    Record<number, Message[]>
  >({});
  const [messagesErrors, setMessagesErrors] = useState<Record<number, string>>(
    {},
  );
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

  // GET /api/conversations once on load. Aborting on unmount stops a late
  // response from updating a page that's gone (and StrictMode's double run).
  useEffect(() => {
    const controller = new AbortController();
    fetchConversations(controller.signal)
      .then((data) => {
        setConversations(data);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof Error ? error.message : "Could not load conversations",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const selectedConversation =
    conversations.find((c) => String(c.id) === selectedParam) ?? null;
  const selectedId = selectedConversation?.id ?? null;
  const selectedMessages =
    selectedId === null
      ? undefined
      : messagesByConversation[selectedId]?.toSorted((a, b) =>
          a.created_at.localeCompare(b.created_at),
        );
  const selectedMessagesError =
    selectedId === null ? null : (messagesErrors[selectedId] ?? null);

  // GET /api/conversations/{id} when a conversation opens.
  useEffect(() => {
    if (selectedId === null) return;
    const controller = new AbortController();
    fetchConversation(selectedId, controller.signal)
      .then((detail) => {
        // Keep replies sent on this page (negative ids, not saved to the
        // server yet) so the fresh copy from the server doesn't drop them.
        setMessagesByConversation((current) => ({
          ...current,
          [selectedId]: [
            ...detail.messages,
            ...(current[selectedId] ?? []).filter((m) => m.id < 0),
          ],
        }));
        setMessagesErrors((current) => {
          const next = { ...current };
          delete next[selectedId];
          return next;
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setMessagesErrors((current) => ({
          ...current,
          [selectedId]:
            error instanceof Error ? error.message : "Could not load messages",
        }));
      });
    return () => controller.abort();
  }, [selectedId]);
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
    setMessagesByConversation((current) => ({
      ...current,
      [conversationId]: [
        ...(current[conversationId] ?? []),
        {
          // Negative so it can't clash with a real id from the server.
          id: -Date.now(),
          conversation_id: conversationId,
          sender: "agent",
          text,
          created_at: createdAt,
        },
      ],
    }));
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
        isLoading={isLoading}
        error={loadError}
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
        messagesError={selectedMessagesError}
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
