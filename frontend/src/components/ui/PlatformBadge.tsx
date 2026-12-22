import type { ConversationPlatform } from "@/api/conversations";
import Badge from "@/components/ui/Badge";
import { PLATFORMS } from "@/constants/platforms";

// The Test Customer isn't a channel, so it isn't in PLATFORMS (Settings lists those).
const TEST_BADGE = { label: "Test", badgeClassName: "bg-gray-100 text-gray-700" };

export default function PlatformBadge({ platform }: { platform: ConversationPlatform }) {
  const { label, badgeClassName } = platform === "test" ? TEST_BADGE : PLATFORMS[platform];
  return <Badge className={badgeClassName}>{label}</Badge>;
}
