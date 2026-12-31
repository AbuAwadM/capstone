import { useEffect, useState } from "react";
import { generateDraft } from "@/api/ai";
import { useAuth } from "@/hooks/useAuth";
import BusinessAssistant from "./BusinessAssistant";
import {
  fetchConversation,
  fetchConversations,
  patchConversation,
  postMessage,
  type Conversation,
  type ConversationStatus,
  type ConversationUpdate,
  type Message,
} from "@/api/conversations";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { CONVERSATION_PARAM } from "@/routes/paths";
import InboxSection from "./Inbox/InboxSection";
import InfoSection from "./Info/InfoSection";
import ConversationSection from "./Conversation/ConversationSection";

// How often the console checks for new messages.
const REFRESH_MS = 5000;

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
  const [aiDrafts, setAiDrafts] = useState<Record<number, { text: string; messageId: number }>>({});
  const [aiBusy, setAiBusy] = useState<number | null>(null);
  const [aiErrors, setAiErrors] = useState<Record<number, string>>({});
  const [assistantOpen, setAssistantOpen] = useState(false);
  const { agent } = useAuth();
  const [inboxQuery, setInboxQuery] = useState("");
  const [inboxStatusFilter, setInboxStatusFilter] =
    useState<ConversationStatus | null>(null);
  // The half-typed reply, tagged with its conversation so it doesn't follow you to another chat.
  const [draft, setDraft] = useState<{ conversationId: number; text: string; aiSourceId?: number }>({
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
    const load = () => fetchConversations(controller.signal)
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
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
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
  const latestMessage = selectedMessages?.reduce<Message | undefined>((latest, item) =>
    !latest || item.id > latest.id ? item : latest, undefined);
  const selectedAiDraft = selectedId === null ? undefined : aiDrafts[selectedId];
  const currentAiDraft = selectedAiDraft && selectedAiDraft.messageId === latestMessage?.id
    ? selectedAiDraft : undefined;
  const selectedMessagesError =
    selectedId === null ? null : (messagesErrors[selectedId] ?? null);

  // GET /api/conversations/{id} when a conversation opens.
  useEffect(() => {
    if (selectedId === null) return;
    const controller = new AbortController();
    const load = () => fetchConversation(selectedId, controller.signal)
      .then((detail) => {
        setMessagesByConversation((current) => ({
          ...current,
          [selectedId]: detail.messages,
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
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [selectedId]);
  const draftText =
    selectedConversation && draft.conversationId === selectedConversation.id
      ? draft.text
      : "";
  const inboxConversations = conversations.toSorted((a, b) =>
    b.last_message_at.localeCompare(a.last_message_at),
  );

  async function updateConversation(
    conversationId: number,
    changes: ConversationUpdate,
  ) {
    try {
      const saved = await patchConversation(conversationId, changes);
      setConversations((current) =>
        current.map((c) => (c.id === conversationId ? saved : c)),
      );
    } catch (error) {
      alert(error instanceof Error ? error.message : "The change wasn't saved");
    }
  }

  function removeAiDraft(conversationId: number) {
    setAiDrafts((current) => {
      const next = { ...current };
      delete next[conversationId];
      return next;
    });
  }

  async function regenerateAiDraft(conversationId: number) {
    if (aiBusy !== null || !latestMessage || latestMessage.sender !== "customer") return;
    const messageId = latestMessage.id;
    setAiBusy(conversationId);
    setAiErrors(current => ({ ...current, [conversationId]: "" }));
    removeAiDraft(conversationId);
    try {
      const result = await generateDraft(conversationId, messageId, latestMessage.text);
      if (result.reply) setAiDrafts(current => ({
        ...current, [conversationId]: { text: result.reply!, messageId },
      }));
      else setAiErrors(current => ({ ...current, [conversationId]: "AI is unavailable for this conversation." }));
    } catch (error) {
      setAiErrors(current => ({ ...current, [conversationId]: error instanceof Error ? error.message : "Could not generate a reply" }));
    } finally {
      setAiBusy(null);
    }
  }

  async function sendMessage(conversationId: number, text: string, sourceId?: number) {
    try {
      const message = await postMessage(conversationId, text, sourceId);
      setDraft({ conversationId, text: "" });
      removeAiDraft(conversationId);
      setMessagesByConversation((current) => ({
        ...current,
        [conversationId]: [...(current[conversationId] ?? []), message],
      }));
    } catch (error) {
      alert(error instanceof Error ? error.message : "The message wasn't sent");
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {agent?.role === "admin" && (
        <div className="flex shrink-0 justify-end px-4 pt-3">
          <button type="button" onClick={() => setAssistantOpen(true)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Business AI Assistant</button>
        </div>
      )}
      {assistantOpen && agent?.role === "admin" && <BusinessAssistant onClose={() => setAssistantOpen(false)} />}
      <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-1 gap-4 p-4">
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
          setDraft({ conversationId: selectedConversation.id, text, aiSourceId: text && draft.conversationId === selectedConversation.id ? draft.aiSourceId : undefined })
        }
        onUpdate={(changes) =>
          selectedConversation &&
          updateConversation(selectedConversation.id, changes)
        }
        onSend={(text) =>
          selectedConversation && sendMessage(selectedConversation.id, text, draft.conversationId === selectedConversation.id ? draft.aiSourceId : undefined)
        }
        aiDraft={currentAiDraft?.text ?? null}
        aiBusy={aiBusy !== null}
        canGenerateAiDraft={latestMessage?.sender === "customer" && selectedConversation?.status !== "closed"}
        aiError={selectedId === null ? "" : aiErrors[selectedId] ?? ""}
        onSendAiDraft={() => {
          if (selectedConversation && currentAiDraft) {
            sendMessage(selectedConversation.id, currentAiDraft.text, currentAiDraft.messageId);
          }
        }}
        onEditAiDraft={() => {
          if (!selectedConversation || !currentAiDraft) return;
          setDraft({ conversationId: selectedConversation.id, text: currentAiDraft.text, aiSourceId: currentAiDraft.messageId });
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
    </div>
  );
}

export default AgentConsolePage;
