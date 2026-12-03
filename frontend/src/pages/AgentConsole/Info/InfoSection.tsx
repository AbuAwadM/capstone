import { Link } from "react-router";
import type { Conversation } from "@/types/conversation";
import EmptySidePanel from "@/components/layout/TabularPageLayout/EmptySidePanel";
import CustomerProfile from "@/components/customer/CustomerProfile";
import { CUSTOMERS, ORDERS_BY_CUSTOMER } from "@/components/customer/customerData";
import { customerPath } from "@/routes/paths";

interface InfoSectionProps {
  conversation: Conversation | null;
  /** Every conversation, so the profile's history reflects status changes made here. */
  conversations: Conversation[]; // newest activity first
}

/** The open conversation's customer: who they are and what they've ordered, beside the chat. */
function InfoSection({ conversation, conversations }: InfoSectionProps) {
  if (!conversation) {
    return <EmptySidePanel message="Customer details appear here when a conversation is open." />;
  }

  const customerId = conversation.customer.id;
  const customer = CUSTOMERS.find((c) => c.id === customerId);
  if (!customer) {
    return <EmptySidePanel message="No customer profile found for this conversation." />;
  }

  return (
    <CustomerProfile
      customer={customer}
      orders={ORDERS_BY_CUSTOMER.get(customerId) ?? []}
      conversations={conversations.filter((c) => c.customer.id === customerId)}
      currentConversationId={conversation.id}
      headerAction={
        <Link
          to={customerPath(customerId)}
          className="text-sm font-medium text-blue-600 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Open in Customers
        </Link>
      }
    />
  );
}

export default InfoSection;
