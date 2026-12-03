import type { Conversation } from "@/api/conversations";
import type { Customer } from "@/types/customer";
import type { Order } from "@/types/order";
import Avatar from "@/components/ui/Avatar";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { formatDate, formatPrice, toTelHref } from "@/utils/format";
import CustomerOrderList from "./CustomerOrderList";
import CustomerConversationList from "./CustomerConversationList";

interface CustomerSidePanelProps {
  // null = nothing selected yet.
  customer: Customer | null;
  orders: Order[];
  conversations: Conversation[];
}

// Same structure as the order panel: edge-to-edge sections split by one divider style.
// Header, stats and contact keep their height; the history below scrolls.
function CustomerSidePanel({
  customer,
  orders,
  conversations,
}: CustomerSidePanelProps) {
  if (!customer) {
    return (
      <div className="flex h-full items-center justify-center bg-white rounded-lg shadow p-4 text-center text-sm text-gray-500">
        Select a customer to see their orders and conversations.
      </div>
    );
  }

  const stats = [
    { label: "Orders", value: customer.ordersCount },
    { label: "Spent", value: formatPrice(customer.totalSpent) },
    { label: "Chats", value: conversations.length },
  ];

  return (
    <div className="flex flex-col h-full bg-white rounded-lg shadow overflow-hidden">
      {/* Header */}
      <header className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-200">
        <Avatar
          name={customer.name}
          src={customer.profilePictureUrl}
          className="w-10 h-10"
        />
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{customer.name}</h2>
          <p className="text-xs text-gray-500">
            Customer since {formatDate(customer.createdAt)}
          </p>
        </div>
      </header>

      {/* Stats */}
      <dl className="shrink-0 grid grid-cols-3 divide-x divide-gray-200 border-b border-gray-200">
        {stats.map((stat) => (
          // dt must come first in the markup; flex-col-reverse shows the value on top.
          <div
            key={stat.label}
            className="flex flex-col-reverse px-4 py-3 text-center"
          >
            <dt className="text-xs text-gray-500">{stat.label}</dt>
            <dd className="font-semibold text-gray-900 tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Contact */}
      <section className="shrink-0 px-4 py-3 border-b border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Contact</h3>
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-gray-600">Phone</dt>
            <dd>
              {customer.phone ? (
                <a
                  href={toTelHref(customer.phone)}
                  className="text-blue-600 hover:underline tabular-nums"
                >
                  {customer.phone}
                </a>
              ) : (
                <span className="text-gray-400">—</span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-gray-600">City</dt>
            <dd className={customer.city ? "text-gray-900" : "text-gray-400"}>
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
      </section>

      {/* History */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <CustomerOrderList orders={orders} />
        <CustomerConversationList conversations={conversations} />
      </div>
    </div>
  );
}

export default CustomerSidePanel;
