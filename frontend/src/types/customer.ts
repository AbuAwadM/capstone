import type { Platform } from "@/types/conversation";

// Customers are created when someone first messages the shop; the admin can't add or merge them.
// The counts and totals are worked out by the backend from the customer's orders and conversations.
export interface Customer {
  id: number;
  name: string;
  profilePictureUrl: string | null;
  channels: Platform[];
  phone: string | null; // e.g. from WhatsApp, or given in a chat
  city: string | null; // from their latest shipping address
  ordersCount: number;
  openOrdersCount: number;
  totalSpent: number; // paid orders only (cash collected, not refunded)
  lastContactAt: string | null; // ISO date-time of the latest message
  createdAt: string; // ISO date-time
}
