import { useEffect, useState } from "react";
import { generateDraft } from "@/api/ai";
import {
  discardAiDraft,
  ensureTestConversation,
  fetchConversation,
  fetchConversations,
  patchConversation,
  postCustomerMessage,
  postMessage,
  type Conversation,
  type ConversationStatus,
  type ConversationUpdate,
  type AiDraft,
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
  // Review First: the AI's draft per conversation, written by the backend when the customer writes.
  const [aiDrafts, setAiDrafts] = useState<Record<number, AiDraft | null>>({});
  // Drafts already edited, or discarded, by customer message ID.
  const [hiddenDrafts, setHiddenDrafts] = useState<number[]>([]);
  const [aiBusy, setAiBusy] = useState<number | null>(null);
  const [aiErrors, setAiErrors] = useState<Record<number, string>>({});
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
  const latestMessage = selectedMessages?.reduce<Message | undefined>((latest, item) =>
    !latest || item.id > latest.id ? item : latest, undefined);
  const selectedAiDraft = selectedId === null ? undefined : aiDrafts[selectedId];
  const visibleAiDraft =
    selectedAiDraft &&
    selectedAiDraft.message_id === latestMessage?.id &&
    !hiddenDrafts.includes(selectedAiDraft.message_id)
      ? selectedAiDraft
      : undefined;
  const isAiWriting = visibleAiDraft?.text === null;
  const currentAiDraft = visibleAiDraft?.text
    ? { text: visibleAiDraft.text, messageId: visibleAiDraft.message_id }
    : undefined;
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
        setAiDrafts((current) => ({ ...current, [selectedId]: detail.ai_draft }));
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

  function hideAiDraft(messageId: number) {
    setHiddenDrafts((current) => [...current, messageId]);
  }

  async function discardDraft(conversationId: number, messageId: number) {
    hideAiDraft(messageId);
    try {
      await discardAiDraft(conversationId, messageId);
    } catch (error) {
      alert(error instanceof Error ? error.message : "The draft wasn't discarded");
    }
  }

  async function regenerateAiDraft(conversationId: number) {
    if (aiBusy !== null || !latestMessage || latestMessage.sender !== "customer") return;
    const messageId = latestMessage.id;
    setAiBusy(conversationId);
    setAiErrors(current => ({ ...current, [conversationId]: "" }));
    try {
      const result = await generateDraft(conversationId, messageId, latestMessage.text);
      if (result.reply) {
        setAiDrafts(current => ({
          ...current, [conversationId]: { text: result.reply, message_id: messageId },
        }));
      }
      else setAiErrors(current => ({ ...current, [conversationId]: "AI is unavailable for this conversation." }));
    } catch (error) {
      setAiErrors(current => ({ ...current, [conversationId]: error instanceof Error ? error.message : "Could not generate a reply" }));
    } finally {
      setAiBusy(null);
    }
  }

  async function sendMessage(conversationId: number, text: string, sourceId?: number) {
    try {
      // In the Test Customer's chat you write as the customer, and the AI answers.
      const isTest = conversationId === testConversation?.id;
      const message = isTest
        ? await postCustomerMessage(conversationId, text)
        : await postMessage(conversationId, text, sourceId);
      setDraft({ conversationId, text: "" });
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
          aiBusy={(aiBusy !== null && aiBusy === selectedId) || isAiWriting}
          aiError={selectedId === null ? "" : aiErrors[selectedId] ?? ""}
          onSendAiDraft={() => {
            if (selectedConversation && currentAiDraft) {
              sendMessage(selectedConversation.id, currentAiDraft.text, currentAiDraft.messageId);
            }
          }}
          onEditAiDraft={() => {
            if (!selectedConversation || !currentAiDraft) return;
            setDraft({ conversationId: selectedConversation.id, text: currentAiDraft.text, aiSourceId: currentAiDraft.messageId });
            hideAiDraft(currentAiDraft.messageId);
          }}
          onRegenerateAiDraft={() =>
            selectedConversation && regenerateAiDraft(selectedConversation.id)
          }
          onDiscardAiDraft={() =>
            selectedConversation &&
            currentAiDraft &&
            discardDraft(selectedConversation.id, currentAiDraft.messageId)
          }
        />
      )}
      <InfoSection />
    </div>
  );
}

export default AgentConsolePage;
