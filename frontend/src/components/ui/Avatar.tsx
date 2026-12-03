import { useState } from "react";

interface AvatarProps {
  /** Person's name — used for the initials fallback. */
  name: string;
  /** Profile picture URL. Falls back to the name's initials when missing or broken. */
  src?: string | null;
  /** Tailwind size classes. Defaults to 32px. */
  className?: string;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// Initials are drawn locally rather than fetched from a placeholder service,
// so customer names never leave the browser and avatars work offline.
export default function Avatar({ name, src, className = "w-8 h-8" }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shapeClassName = `rounded-full shrink-0 ${className}`;

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setFailedSrc(src)}
        className={`object-cover bg-gray-200 ${shapeClassName}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center text-xs font-semibold text-gray-700 bg-gray-200 select-none ${shapeClassName}`}
    >
      {initials(name)}
    </span>
  );
}
