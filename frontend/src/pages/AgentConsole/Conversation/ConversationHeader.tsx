import { Link } from "react-router";
import type { Conversation, ConversationUpdate } from "@/types/conversation";
import Button from "@/components/ui/Button";
import ButtonGroup from "@/components/ui/ButtonGroup";
import OptionBadge from "@/components/ui/OptionBadge";
import PlatformBadge from "@/components/ui/PlatformBadge";
import { AI_MODE_OPTIONS, CONVERSATION_STATUS_OPTIONS } from "@/constants/conversations";
import { customerPath } from "@/routes/paths";
import BackButton from "./BackButton";

const HUMAN_MODE_DESCRIPTION = "The AI is paused; only people reply.";

interface ConversationHeaderProps {
  conversation: Conversation;
  onUpdate: (changes: ConversationUpdate) => void;
  onBack: () => void;
}

// Rendered inside the SidePanel header.
function ConversationHeader({ conversation, onUpdate, onBack }: ConversationHeaderProps) {
  const isHuman = conversation.ai_paused;
  const isClosed = conversation.status === "closed";
  const modeDescription = isHuman
    ? HUMAN_MODE_DESCRIPTION
    : AI_MODE_OPTIONS.find((option) => option.value === conversation.ai_mode)?.description;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <BackButton onClick={onBack} />
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h2 className="truncate text-lg font-semibold text-gray-900">
            {conversation.customer.name}
          </h2>
          <OptionBadge options={CONVERSATION_STATUS_OPTIONS} value={conversation.status} />
        </div>
        {/* Closing marks the chat as handled; a reply (or Reopen) brings it back. */}
        <Button
          color="clear"
          onClick={() => onUpdate({ status: isClosed ? "open" : "closed" })}
        >
          {isClosed ? "Reopen" : "Close"}
        </Button>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
        <PlatformBadge platform={conversation.platform} />
        <span className="min-w-0 truncate">{conversation.title}</span>
        {/* The info column is hidden below xl, so link to the full profile instead. */}
        <Link
          to={customerPath(conversation.customer.id)}
          className="ml-auto shrink-0 text-blue-600 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 xl:hidden"
        >
          Customer profile
        </Link>
      </div>

      {/* Review first: the AI drafts, an agent approves. Auto-send: the AI replies on its own.
          Human: the AI is paused (ai_paused) and only people reply; ai_mode is kept for when it's back on. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ButtonGroup
          size="small"
          label="AI reply mode"
          buttons={[
            {
              label: "Review First",
              active: !isHuman && conversation.ai_mode === "review_first",
              onClick: () => onUpdate({ ai_paused: false, ai_mode: "review_first" }),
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
        <p className="text-xs text-gray-500" aria-live="polite">
          {modeDescription}
        </p>
      </div>
    </div>
  );
}

export default ConversationHeader;
