import type { LucideIcon } from "lucide-react";
import { Package } from "lucide-react";

interface ThumbnailProps {
  /** Image URL. Shows `fallbackIcon` on a grey tile when missing. */
  src?: string | null;
  fallbackIcon?: LucideIcon;
  /** Tailwind size classes. Defaults to 40px. */
  className?: string;
}

export default function Thumbnail({
  src,
  fallbackIcon: FallbackIcon = Package,
  className = "w-10 h-10",
}: ThumbnailProps) {
  return src ? (
    <img src={src} alt="" className={`object-cover rounded-md shrink-0 ${className}`} />
  ) : (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center text-gray-400 bg-gray-100 rounded-md shrink-0 ${className}`}
    >
      <FallbackIcon size={18} strokeWidth={1.5} />
    </div>
  );
}
