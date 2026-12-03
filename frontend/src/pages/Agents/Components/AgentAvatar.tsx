import { Bot } from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import Thumbnail from "@/components/ui/Thumbnail";
import type { Agent } from "@/types/agent";

interface AgentAvatarProps {
  agent: Agent;
  /** Tailwind size classes. Defaults to 32px. */
  className?: string;
}

// People get a round photo or initials; AI agents get a square bot tile, so the two are easy to tell apart.
function AgentAvatar({ agent, className = "w-8 h-8" }: AgentAvatarProps) {
  return agent.kind === "human" ? (
    <Avatar name={agent.name} src={agent.profilePictureUrl} className={className} />
  ) : (
    <Thumbnail fallbackIcon={Bot} className={className} />
  );
}

export default AgentAvatar;
