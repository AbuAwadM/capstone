import { useState, type FormEvent } from "react";
import { askBusiness, readProductImage, type HistoryMessage, type ImageInput } from "@/api/ai";

export default function BusinessAssistant({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<HistoryMessage[]>([]);
  const [text, setText] = useState("");
  const [image, setImage] = useState<ImageInput>();
  const [imageName, setImageName] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const arabic = /[\u0600-\u06ff]/.test(text || messages.at(-1)?.content || "");

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || reading || (!text.trim() && !image)) return;
    const message = text.trim();
    const user: HistoryMessage = { role: "user", content: message || "[image message]" };
    setBusy(true);
    setError("");
    try {
      const result = await askBusiness(message, messages.slice(-10).map(item => ({
        ...item, content: item.content.slice(0, 2000),
      })), image);
      if (result.action === "reset_chat") {
        setMessages(result.reply ? [{ role: "assistant", content: result.reply }] : []);
      } else {
        setMessages(previous => [...previous, user, ...(result.reply
          ? [{ role: "assistant" as const, content: result.reply }] : [])]);
      }
      setText("");
      setImage(undefined);
      setImageName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send / تعذر الإرسال");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <section role="dialog" aria-modal="true" aria-label="Business AI Assistant"
        className="flex h-[min(720px,90vh)] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
        <header className="flex items-center justify-between border-b px-5 py-4">
          <div><h2 className="font-semibold text-gray-900">Business AI Assistant</h2>
          <p className="text-xs text-gray-500">OmniShop · العربية / English</p></div>
          <button type="button" onClick={onClose} className="rounded-lg border px-3 py-1 text-sm">Close / إغلاق</button>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto bg-gray-50 p-5" aria-live="polite">
          {!messages.length && <p className="text-sm text-gray-500">Ask about products, stock or authorized business data. Try a product photo, or type reset.</p>}
          {messages.map((item, index) => (
            <div key={index} dir="auto" className={`w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-xl px-4 py-3 text-sm ${item.role === "user" ? "ml-auto bg-blue-600 text-white" : "border bg-white text-gray-900"}`}>
              {item.content}
            </div>
          ))}
          {busy && <p className="text-sm text-gray-500">{arabic ? "جاري تجهيز الرد…" : "Preparing a response…"}</p>}
        </div>
        <form onSubmit={send} className="space-y-3 border-t p-4">
          {error && <p role="alert" dir="auto" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          {image && <div className="flex items-center gap-3 text-sm">
            <img alt="Selected product" className="size-12 rounded object-contain" src={`data:${image.mime_type};base64,${image.data}`} />
            <span className="min-w-0 flex-1 truncate">{imageName}</span>
            <button type="button" disabled={busy} onClick={() => { setImage(undefined); setImageName(""); }}>Remove / إزالة</button>
          </div>}
          <textarea dir="auto" aria-label="Message" maxLength={4000} rows={2} value={text} disabled={busy}
            onChange={e => setText(e.target.value)} placeholder="Type here / اكتب هنا" className="w-full rounded-lg border p-3 text-sm" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="cursor-pointer rounded-lg border px-3 py-2 text-sm">
              {reading ? "Loading…" : "Attach image / صورة"}
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={busy || reading}
                onChange={async e => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setReading(true); setError(""); setImage(undefined); setImageName("");
                  try { setImage(await readProductImage(file)); setImageName(file.name); }
                  catch (err) { setError(err instanceof Error ? err.message : "Invalid image"); }
                  finally { setReading(false); }
                }} />
            </label>
            <button type="submit" disabled={busy || reading || (!text.trim() && !image)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Send / إرسال</button>
          </div>
        </form>
      </section>
    </div>
  );
}
