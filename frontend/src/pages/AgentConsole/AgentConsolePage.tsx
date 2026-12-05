import { useState } from "react";
import type { ConversationStatus } from "@/api/conversations";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { CONVERSATION_PARAM } from "@/routes/paths";
import InboxSection from "./Inbox/InboxSection";
import InfoSection from "./Info/InfoSection";
import ConversationSection from "./Conversation/ConversationSection";
import { useAgentConsoleData } from "./useAgentConsoleData";

function AgentConsolePage() {
  // The open conversation lives in the URL (?conversation=3), so the Customers page can link to it.
  const [selectedParam, setSelectedParam] = useSearchParamState(CONVERSATION_PARAM);
  const selectedParamId = selectedParam === null ? null : Number(selectedParam);
  const {
    conversations,
    isLoading,
    loadError,
    messagesByConversation,
    messagesErrors,
    actionErrors,
    send,
    update,
  } = useAgentConsoleData(
    selectedParamId !== null && Number.isInteger(selectedParamId) ? selectedParamId : null,
  );

  // The AI's suggested reply per conversation (Review First), keyed by conversation id.
  // Empty until the AI agent writes drafts on the server; the card and its actions are ready for them.
  const [aiDrafts, setAiDrafts] = useState<Record<number, string>>({});
  const [inboxQuery, setInboxQuery] = useState("");
  const [inboxStatusFilter, setInboxStatusFilter] = useState<ConversationStatus | null>(null);
  // The half-typed reply, tagged with its conversation so it doesn't follow you to another chat.
  const [draft, setDraft] = useState<{ conversationId: number; text: string }>({
    conversationId: -1,
    text: "",
  });

  const selectedConversation =
    conversations.find((c) => String(c.id) === selectedParam) ?? null;
  const selectedId = selectedConversation?.id ?? null;
  const selectedMessages =
    selectedId === null
      ? undefined
      : messagesByConversation[selectedId]?.toSorted((a, b) =>
          a.created_at.localeCompare(b.created_at),
        );
  const draftText =
    selectedConversation && draft.conversationId === selectedConversation.id
      ? draft.text
      : "";
  const inboxConversations = conversations.toSorted((a, b) =>
    b.last_message_at.localeCompare(a.last_message_at),
  );

  function removeAiDraft(conversationId: number) {
    setAiDrafts((current) => {
      const next = { ...current };
      delete next[conversationId];
      return next;
    });
  }

  function sendReply(conversationId: number, text: string) {
    setDraft({ conversationId, text: "" });
    // Once anyone replies, the AI's draft answers a message that's already been answered.
    removeAiDraft(conversationId);
    send(conversationId, text);
  }

  return (
    <div className="grid h-full grid-cols-4 grid-rows-1 gap-4 p-4">
      <InboxSection
        conversations={inboxConversations}
        isLoading={isLoading}
        error={loadError}
        selectedId={selectedId}
        onSelect={(id) => setSelectedParam(String(id))}
        query={inboxQuery}
        onQueryChange={setInboxQuery}
        statusFilter={inboxStatusFilter}
        onStatusFilterChange={setInboxStatusFilter}
      />
      <ConversationSection
        conversation={selectedConversation}
        messages={selectedMessages}
        messagesError={selectedId === null ? null : (messagesErrors[selectedId] ?? null)}
        actionError={selectedId === null ? null : (actionErrors[selectedId] ?? null)}
        draft={draftText}
        onDraftChange={(text) =>
          selectedConversation && setDraft({ conversationId: selectedConversation.id, text })
        }
        onUpdate={(changes) =>
          selectedConversation && update(selectedConversation.id, changes)
        }
        onSend={(text) => selectedConversation && sendReply(selectedConversation.id, text)}
        aiDraft={selectedConversation ? (aiDrafts[selectedConversation.id] ?? null) : null}
        onSendAiDraft={() =>
          selectedConversation &&
          sendReply(selectedConversation.id, aiDrafts[selectedConversation.id])
        }
        onEditAiDraft={() => {
          if (!selectedConversation) return;
          setDraft({
            conversationId: selectedConversation.id,
            text: aiDrafts[selectedConversation.id],
          });
          removeAiDraft(selectedConversation.id);
        }}
        onDiscardAiDraft={() =>
          selectedConversation && removeAiDraft(selectedConversation.id)
        }
      />
      <InfoSection />
    </div>
  );
}

export default AgentConsolePage;
