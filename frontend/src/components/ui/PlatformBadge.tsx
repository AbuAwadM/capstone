import type { Platform } from "@/api/conversations";
import Badge from "@/components/ui/Badge";
import { PLATFORMS } from "@/constants/platforms";

export default function PlatformBadge({ platform }: { platform: Platform }) {
  const { label, badgeClassName } = PLATFORMS[platform];
  return <Badge className={badgeClassName}>{label}</Badge>;
}
