import type { ReactNode } from "react";
import { Link } from "react-router";
import type { Conversation } from "@/types/conversation";
import type { Customer } from "@/types/customer";
import type { Order } from "@/types/order";
import Avatar from "@/components/ui/Avatar";
import OptionBadge from "@/components/ui/OptionBadge";
import PlatformBadge from "@/components/ui/PlatformBadge";
import SidePanel, { PanelSection } from "@/components/ui/SidePanel";
import { CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";
import { STATUS_OPTIONS } from "@/constants/orders";
import { conversationPath, orderPath } from "@/routes/paths";
import { formatDate, formatPrice, formatRelativeTime, toTelHref } from "@/utils/format";

// One row style for both history lists.
// -mx-2 on the list + px-2 here: the hover background reaches past the text without shifting it.
const ROW_LINK_CLASS =
  "block rounded-lg px-2 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

interface CustomerProfileProps {
  customer: Customer;
  orders: Order[]; // newest first
  conversations: Conversation[]; // newest first
  /** Highlighted in the conversation list, e.g. the chat open in the Agent Console. */
  currentConversationId?: number;
  /** Shown under the name, e.g. an "Open in Customers" link (below, so narrow columns keep the name readable). */
  headerAction?: ReactNode;
}

/** A customer's details and history, used by the Customers side panel and the Agent Console. */
function CustomerProfile({
  customer,
  orders,
  conversations,
  currentConversationId,
  headerAction,
}: CustomerProfileProps) {
  const stats = [
    { label: "Orders", value: customer.ordersCount },
    { label: "Spent", value: formatPrice(customer.totalSpent) },
    { label: "Chats", value: conversations.length },
  ];

  return (
    <SidePanel
      header={
        <div className="flex items-center gap-3">
          <Avatar name={customer.name} src={customer.profilePictureUrl} className="w-10 h-10" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-gray-900">{customer.name}</h2>
            <p className="text-xs text-gray-500">Customer since {formatDate(customer.createdAt)}</p>
            {headerAction && <div className="mt-1">{headerAction}</div>}
          </div>
        </div>
      }
    >
      <div className="flex-1 min-h-0 overflow-y-auto">
        <dl className="grid grid-cols-3 divide-x divide-gray-200 border-b border-gray-200">
          {stats.map((stat) => (
            // dt must come first in the markup; flex-col-reverse shows the value on top.
            <div key={stat.label} className="flex flex-col-reverse px-4 py-3 text-center">
              <dt className="text-xs text-gray-500">{stat.label}</dt>
              <dd className="font-semibold text-gray-900 tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <PanelSection title="Contact">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-gray-600">Phone</dt>
              <dd>
                {customer.phone ? (
                  <a
                    href={toTelHref(customer.phone)}
                    className="text-blue-600 hover:underline tabular-nums whitespace-nowrap"
                  >
                    {customer.phone}
                  </a>
                ) : (
                  <span className="text-gray-500">—</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-gray-600">City</dt>
              <dd className={customer.city ? "text-gray-900" : "text-gray-500"}>
                {customer.city ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-gray-600">Channels</dt>
              <dd className="flex flex-wrap justify-end gap-1.5">
                {customer.channels.map((platform) => (
                  <PlatformBadge key={platform} platform={platform} />
                ))}
              </dd>
            </div>
          </dl>
        </PanelSection>

        <PanelSection title="Orders">
          {orders.length === 0 ? (
            <p className="text-sm text-gray-500">No orders yet.</p>
          ) : (
            <ul className="-mx-2 space-y-1">
              {orders.map((order) => (
                <li key={order.id}>
                  <Link
                    to={orderPath(order.id)}
                    className={`${ROW_LINK_CLASS} flex items-center justify-between gap-2 hover:bg-gray-100`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 whitespace-nowrap">{order.id}</p>
                      <p className="text-xs text-gray-500">{formatDate(order.placedAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-900 tabular-nums whitespace-nowrap">
                        {formatPrice(order.total)}
                      </span>
                      <OptionBadge options={STATUS_OPTIONS} value={order.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>

        <PanelSection title="Conversation history">
          {conversations.length === 0 ? (
            <p className="text-sm text-gray-500">No conversations yet.</p>
          ) : (
            <ul className="-mx-2 space-y-1">
              {conversations.map((conversation) => {
                const isCurrent = conversation.id === currentConversationId;
                return (
                  <li key={conversation.id}>
                    <Link
                      to={conversationPath(conversation.id)}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`${ROW_LINK_CLASS} ${isCurrent ? "bg-blue-50" : "hover:bg-gray-100"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-gray-900">{conversation.title}</p>
                        <span className="shrink-0 text-xs text-gray-500">
                          {formatRelativeTime(conversation.last_message_at)}
                        </span>
                      </div>
                      <div className="mt-1 flex gap-1.5">
                        <PlatformBadge platform={conversation.platform} />
                        <OptionBadge
                          options={CONVERSATION_STATUS_OPTIONS}
                          value={conversation.status}
                        />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelSection>
      </div>
    </SidePanel>
  );
}

export default CustomerProfile;
