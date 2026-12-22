import { useEffect, useState } from "react";
import {
  ensureTestConversation,
  fetchConversation,
  fetchConversations,
  patchConversation,
  postCustomerMessage,
  postMessage,
  type Conversation,
  type ConversationStatus,
  type ConversationUpdate,
  type Message,
} from "@/api/conversations";
import { useAuth } from "@/hooks/useAuth";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import { canUseAiAssistant } from "@/routes/access";
import { CONVERSATION_PARAM } from "@/routes/paths";
import { formatRelativeTime, initialsAvatar } from "@/utils/format";
import AiChatSection from "./AiChat/AiChatSection";
import InboxItem from "./Inbox/InboxItem";
import InboxSection from "./Inbox/InboxSection";
import InfoSection from "./Info/InfoSection";
import ConversationSection from "./Conversation/ConversationSection";

// How often the console checks for new messages.
const REFRESH_MS = 5000;
// ?conversation=ai opens the AI Assistant pin.
const AI_ASSISTANT_PARAM = "ai";

function AgentConsolePage() {
  const { agent } = useAuth();
  const showAiAssistant = canUseAiAssistant(agent);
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
  const [aiDrafts, setAiDrafts] = useState<Record<number, string>>({});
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
    // Make sure the Test Customer's chat exists before the first load.
    ensureTestConversation()
      .catch(() => {}) // the inbox still works without it
      .finally(() => {
        if (!controller.signal.aborted) load();
      });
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
  // The Test Customer is pinned above the inbox, so it isn't in the list too.
  const testConversation =
    conversations.find((c) => c.platform === "test") ?? null;
  const isAiAssistantOpen =
    showAiAssistant && selectedParam === AI_ASSISTANT_PARAM;
  const inboxConversations = conversations
    .filter((c) => c.platform !== "test")
    .toSorted((a, b) => b.last_message_at.localeCompare(a.last_message_at));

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

  // TODO (AI phase): ask the AI for a new draft. Nothing creates drafts yet.
  function regenerateAiDraft(conversationId: number) {
    removeAiDraft(conversationId);
  }

  async function sendMessage(conversationId: number, text: string) {
    try {
      // In the Test Customer's chat you write as the customer, and the AI answers.
      const isTest = conversationId === testConversation?.id;
      const message = await (isTest ? postCustomerMessage : postMessage)(
        conversationId,
        text,
      );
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
        pinned={
          <>
            {showAiAssistant && (
              <li>
                <InboxItem
                  profilePicture={initialsAvatar("AI Assistant")}
                  sender="AI Assistant"
                  time="Admins"
                  isSelected={isAiAssistantOpen}
                  onClick={() => setSelectedParam(AI_ASSISTANT_PARAM)}
                />
              </li>
            )}
            {testConversation && (
              <li>
                <InboxItem
                  profilePicture={initialsAvatar(testConversation.customer.name)}
                  sender={testConversation.customer.name}
                  platform="test"
                  status={testConversation.status}
                  time={formatRelativeTime(testConversation.last_message_at)}
                  isSelected={testConversation.id === selectedId}
                  onClick={() => setSelectedParam(String(testConversation.id))}
                />
              </li>
            )}
          </>
        }
      />
      {isAiAssistantOpen ? (
        <AiChatSection />
      ) : (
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
      )}
      <InfoSection />
    </div>
  );
}

export default AgentConsolePage;
