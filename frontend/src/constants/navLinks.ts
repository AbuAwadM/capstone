import {
  Box,
  Headset,
  LayoutGrid,
  MessagesSquare,
  Settings2,
  ShoppingBag,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { PATHS } from "@/routes/paths";

export interface NavLinkItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const navLinks: NavLinkItem[] = [
  { label: "Dashboard", to: PATHS.dashboard, icon: LayoutGrid },
  { label: "Agent Console", to: PATHS.agentConsole, icon: MessagesSquare },
  { label: "Products", to: PATHS.products, icon: Box },
  { label: "Orders", to: PATHS.orders, icon: ShoppingBag },
  { label: "Customers", to: PATHS.customers, icon: UsersRound },
  { label: "Agents", to: PATHS.agents, icon: Headset },
  { label: "Settings", to: PATHS.settings, icon: Settings2 },
];
