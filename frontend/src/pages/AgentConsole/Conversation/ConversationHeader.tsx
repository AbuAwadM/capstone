import type { Conversation, ConversationUpdate } from "@/api/conversations";
import Badge from "@/components/ui/Badge";
import ButtonGroup from "@/components/ui/ButtonGroup";
import OptionBadge from "@/components/ui/OptionBadge";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";

interface ConversationHeaderProps {
  conversation: Conversation;
  onUpdate: (changes: ConversationUpdate) => void;
}

function ConversationHeader({
  conversation,
  onUpdate,
}: ConversationHeaderProps) {
  const isHuman = conversation.ai_paused;

  return (
    <header className="shrink-0 px-4 py-3 border-b border-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-lg font-semibold">
            {conversation.customer.name}
          </h2>
          <OptionBadge
            options={CONVERSATION_STATUS_OPTIONS}
            value={conversation.status}
          />
        </div>
        {/* Review first: the AI drafts, an agent approves. Auto-send: the AI replies on its own.
            Human: the AI is paused (ai_paused) and only people reply; ai_mode is kept for when it's back on. */}
        <ButtonGroup
          size="small"
          buttons={[
            {
              label: "Review First",
              active: !isHuman && conversation.ai_mode === "review_first",
              onClick: () =>
                onUpdate({ ai_paused: false, ai_mode: "review_first" }),
            },
            {
              label: "Auto-Send",
              active: !isHuman && conversation.ai_mode === "auto_send",
              onClick: () => onUpdate({ ai_paused: false, ai_mode: "auto_send" }),
            },
            {
              label: "Human Mode",
              active: isHuman,
              onClick: () => onUpdate({ ai_paused: true }),
            },
          ]}
        />
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <PlatformBadge platform={conversation.platform} />
        {conversation.is_comment && <Badge>Comment</Badge>}
      </div>
    </header>
  );
}

export default ConversationHeader;
