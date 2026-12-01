import type { Platform } from "@/api/conversations";
import Avatar from "@/components/ui/Avatar";
import PlatformBadge from "@/components/ui/PlatformBadge";

export interface InboxItemProps {
  id: number;
  profilePicture: string;
  sender: string;
  time: string;
  platform: Platform;
}

function InboxItem({
  profilePicture,
  sender,
  time,
  platform,
}: Omit<InboxItemProps, "id">) {
  return (
    <div className="flex items-center justify-between p-2 hover:bg-gray-100 rounded-lg cursor-pointer">
      <div className="flex items-center space-x-2">
        <Avatar name={sender} src={profilePicture} />
        <div className="flex flex-col items-start gap-1">
          <span className="text-sm font-medium text-gray-900">{sender}</span>
          <PlatformBadge platform={platform} />
        </div>
      </div>
      <span className="text-sm text-gray-500">{time}</span>
    </div>
  );
}

export default InboxItem;