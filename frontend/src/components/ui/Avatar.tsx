import { initialsAvatar } from "@/utils/format";

interface AvatarProps {
  /** Person's name — used for the initials fallback. */
  name: string;
  /** Profile picture URL. Falls back to the name's initials when missing. */
  src?: string | null;
  /** Tailwind size classes. Defaults to 32px. */
  className?: string;
}

export default function Avatar({ name, src, className = "w-8 h-8" }: AvatarProps) {
  return (
    <img
      src={src ?? initialsAvatar(name)}
      alt=""
      className={`object-cover bg-gray-300 rounded-full shrink-0 ${className}`}
    />
  );
}
