import { useEffect, useRef, useState } from "react";
import { describeError } from "@/api/client";
import {
  fetchConversation,
  fetchConversations,
  sendMessage,
  updateConversation,
  type Conversation,
  type ConversationUpdate,
  type Message,
} from "@/api/conversations";

// How often the inbox and the open chat check for new messages. Customers'
// messages arrive through webhooks on the server, so the page asks for them.
const POLL_INTERVAL_MS = 5000;

function withoutKey<T>(record: Record<number, T>, key: number): Record<number, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

/**
 * The Agent Console's server data: the inbox, the open conversation's messages,
 * and the actions that change them (send a reply, switch mode, resolve).
 *
 * Changes show at once and are then confirmed by the server: a reply appears
 * as "Sending..." with a temporary negative id until the server returns it.
 */
export function useAgentConsoleData(selectedId: number | null) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Each opened conversation's messages, keyed by conversation id.
  // A missing entry means they haven't loaded yet.
  const [messagesByConversation, setMessagesByConversation] = useState<
    Record<number, Message[]>
  >({});
  const [messagesErrors, setMessagesErrors] = useState<Record<number, string>>({});
  // A change the server refused (e.g. switching mode), shown in that conversation.
  const [actionErrors, setActionErrors] = useState<Record<number, string>>({});
  // Replies still on their way, per conversation. Polls leave that chat's messages
  // alone meanwhile, so a reply doesn't show twice (saved copy + temporary copy).
  const sendingCount = useRef(new Map<number, number>());

  // GET /api/conversations on load, then every few seconds while the tab is visible.
  // Aborting on unmount stops a late response from updating a page that's gone.
  useEffect(() => {
    const controller = new AbortController();
    function load() {
      fetchConversations(controller.signal)
        .then((data) => {
          setConversations(data);
          setLoadError(null);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setLoadError(describeError(error, "Could not load conversations"));
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false);
        });
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, POLL_INTERVAL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  // GET /api/conversations/{id} when a conversation opens, then every few seconds.
  useEffect(() => {
    if (selectedId === null) return;
    const controller = new AbortController();
    const sending = sendingCount.current;
    function load(id: number) {
      fetchConversation(id, controller.signal)
        .then(({ messages, ...conversation }) => {
          setConversations((current) =>
            current.map((c) => (c.id === id ? conversation : c)),
          );
          setMessagesByConversation((current) => {
            if (sending.get(id) && current[id]) return current;
            // Keep replies that failed before reaching the server (negative ids),
            // so the agent still sees what didn't go out.
            return {
              ...current,
              [id]: [...messages, ...(current[id] ?? []).filter((m) => m.id < 0)],
            };
          });
          setMessagesErrors((current) => withoutKey(current, id));
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setMessagesErrors((current) => ({
            ...current,
            [id]: describeError(error, "Could not load messages"),
          }));
        });
    }
    load(selectedId);
    const timer = setInterval(() => {
      if (!document.hidden) load(selectedId);
    }, POLL_INTERVAL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [selectedId]);

  function replaceMessage(conversationId: number, messageId: number, next: Message) {
    setMessagesByConversation((current) => ({
      ...current,
      [conversationId]: (current[conversationId] ?? []).map((m) =>
        m.id === messageId ? next : m,
      ),
    }));
  }

  /** POST /api/conversations/{id}/messages. Shows the reply at once as "Sending...". */
  function send(conversationId: number, text: string) {
    const createdAt = new Date().toISOString();
    const temporary: Message = {
      // Negative so it can't clash with a real id from the server.
      id: -Date.now(),
      conversation_id: conversationId,
      sender: "agent",
      text,
      created_at: createdAt,
      status: "pending",
      error: null,
    };
    setMessagesByConversation((current) => ({
      ...current,
      [conversationId]: [...(current[conversationId] ?? []), temporary],
    }));
    // A reply moves the conversation to the top of the inbox, and reopens it if it was closed.
    setConversations((current) =>
      current.map((c) =>
        c.id === conversationId ? { ...c, last_message_at: createdAt, status: "open" } : c,
      ),
    );

    const sending = sendingCount.current;
    sending.set(conversationId, (sending.get(conversationId) ?? 0) + 1);
    sendMessage(conversationId, text)
      .then((saved) => replaceMessage(conversationId, temporary.id, saved))
      .catch((error: unknown) =>
        replaceMessage(conversationId, temporary.id, {
          ...temporary,
          status: "failed",
          error: describeError(error, "Couldn't send. Check your connection."),
        }),
      )
      .finally(() => {
        const left = (sending.get(conversationId) ?? 1) - 1;
        if (left > 0) sending.set(conversationId, left);
        else sending.delete(conversationId);
      });
  }

  /** PATCH /api/conversations/{id}. Shows the change at once and undoes it if the server refuses. */
  function update(conversationId: number, changes: ConversationUpdate) {
    const previous = conversations.find((c) => c.id === conversationId);
    if (!previous) return;
    const undo = Object.fromEntries(
      Object.keys(changes).map((key) => [key, previous[key as keyof ConversationUpdate]]),
    ) as ConversationUpdate;

    setActionErrors((current) => withoutKey(current, conversationId));
    setConversations((current) =>
      current.map((c) => (c.id === conversationId ? { ...c, ...changes } : c)),
    );
    updateConversation(conversationId, changes)
      .then((saved) =>
        setConversations((current) =>
          current.map((c) => (c.id === conversationId ? saved : c)),
        ),
      )
      .catch((error: unknown) => {
        setConversations((current) =>
          current.map((c) => (c.id === conversationId ? { ...c, ...undo } : c)),
        );
        setActionErrors((current) => ({
          ...current,
          [conversationId]: describeError(error, "Couldn't save the change. Try again."),
        }));
      });
  }

  return {
    conversations,
    isLoading,
    loadError,
    messagesByConversation,
    messagesErrors,
    actionErrors,
    send,
    update,
  };
}
