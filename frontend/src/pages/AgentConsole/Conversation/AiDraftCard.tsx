import {
  Pencil,
  RefreshCw,
  SendHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import Button from "@/components/ui/Button";

interface AiDraftCardProps {
  text: string;
  onSend: () => void;
  /** Moves the draft into the reply box so the agent can change it before sending. */
  onEdit: () => void;
  /** Without it there's no Regenerate button. */
  onRegenerate?: () => void;
  onDiscard: () => void;
}

// Review First: the AI's suggested reply, waiting for an agent to approve it.
function AiDraftCard({
  text,
  onSend,
  onEdit,
  onRegenerate,
  onDiscard,
}: AiDraftCardProps) {
  return (
    <section
      aria-label="AI draft reply"
      className="mb-3 rounded-xl border border-violet-200 bg-violet-50 p-3"
    >
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-violet-700">
        <Sparkles size={14} aria-hidden />
        AI draft reply
      </h3>
      <p className="mt-1.5 whitespace-pre-wrap text-sm text-gray-900">{text}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button onClick={onSend}>
          <SendHorizontal size={14} aria-hidden />
          Send draft
        </Button>
        <Button color="clear" className="bg-white" onClick={onEdit}>
          <Pencil size={14} aria-hidden />
          Edit
        </Button>
        {onRegenerate && (
          <Button color="clear" className="bg-white" onClick={onRegenerate}>
            <RefreshCw size={14} aria-hidden />
            Regenerate
          </Button>
        )}
        <Button
          color="clear"
          className="ml-auto bg-white text-red-600 hover:bg-red-50"
          onClick={onDiscard}
        >
          <Trash2 size={14} aria-hidden />
          Discard
        </Button>
      </div>
    </section>
  );
}

export default AiDraftCard;
