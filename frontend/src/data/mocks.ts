// Placeholder data until the backend is connected. This is the only file that imports the JSON:
// pages read from here, so swapping in API calls later happens in one place.
// The casts tell TypeScript what each file holds; JSON strings would otherwise widen past our unions.
import type { Agent } from "@/types/agent";
import type { Conversation, Message } from "@/types/conversation";
import type { Customer } from "@/types/customer";
import type { Stat } from "@/types/dashboard";
import type { Order } from "@/types/order";
import type { Product } from "@/types/product";
import type { Settings } from "@/types/settings";
import agents from "./dummyAgents.json";
import conversations from "./dummyConversations.json";
import customers from "./dummyCustomers.json";
import dashboardStats from "./dummyDashboardStats.json";
import messages from "./dummyMessages.json";
import orders from "./dummyOrders.json";
import products from "./dummyProducts.json";
import settings from "./dummySettings.json";
import users from "./users.json";

export const MOCK_AGENTS = agents as Agent[];
export const MOCK_CONVERSATIONS = conversations as Conversation[];
export const MOCK_CUSTOMERS = customers as Customer[];
export const MOCK_DASHBOARD_STATS: Stat[] = dashboardStats;
export const MOCK_MESSAGES = messages as Message[];
export const MOCK_ORDERS = orders as Order[];
export const MOCK_PRODUCTS: Product[] = products;
export const MOCK_SETTINGS = settings as Settings;
/** Usernames that can log in until the auth endpoint exists. */
export const MOCK_USERNAMES: string[] = users.map((user) => user.username);
