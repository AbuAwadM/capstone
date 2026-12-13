export const PATHS = {
  login: "/login",
  // The link in an invite: /accept-invite?token=...
  acceptInvite: "/accept-invite",
  dashboard: "/dashboard",
  agentConsole: "/agent-console",
  products: "/products",
  orders: "/orders",
  customers: "/customers",
  agents: "/agents",
  settings: "/settings",
};

// Search params that deep-link to one item on a page, e.g. /orders?order=ORD-1001.
export const ORDER_PARAM = "order";
export const CONVERSATION_PARAM = "conversation";
export const INVITE_TOKEN_PARAM = "token";

export function orderPath(orderId: string): string {
  return `${PATHS.orders}?${new URLSearchParams({ [ORDER_PARAM]: orderId })}`;
}

export function conversationPath(conversationId: number): string {
  return `${PATHS.agentConsole}?${new URLSearchParams({
    [CONVERSATION_PARAM]: String(conversationId),
  })}`;
}
