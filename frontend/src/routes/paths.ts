export const PATHS = {
  login: "/login",
  dashboard: "/dashboard",
  agentConsole: "/agent-console",
  products: "/products",
  orders: "/orders",
  customers: "/customers",
  agents: "/agents",
  settings: "/settings",
} as const;

// Search params that deep-link to one item on a page, e.g. /orders?order=ORD-1001.
export const ORDER_PARAM = "order";
export const CONVERSATION_PARAM = "conversation";
export const CUSTOMER_PARAM = "customer";
export const PRODUCT_PARAM = "product";
export const AGENT_PARAM = "agent";

export function orderPath(orderId: string): string {
  return `${PATHS.orders}?${new URLSearchParams({ [ORDER_PARAM]: orderId })}`;
}

export function conversationPath(conversationId: number): string {
  return `${PATHS.agentConsole}?${new URLSearchParams({
    [CONVERSATION_PARAM]: String(conversationId),
  })}`;
}

export function customerPath(customerId: number): string {
  return `${PATHS.customers}?${new URLSearchParams({ [CUSTOMER_PARAM]: String(customerId) })}`;
}
