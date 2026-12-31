import { apiFetch } from "./client";

export type HistoryMessage = { role: "user" | "assistant"; content: string };
export type ImageInput = { mime_type: "image/jpeg" | "image/png" | "image/webp"; data: string };
export type AIResponse = {
  reply: string | null;
  action: "reply" | "warn_customer" | "pause_ai" | "reject_request" | "ai_unavailable" | "runtime_error" | "reset_chat";
  requires_review: boolean;
};

async function request(url: string, body: unknown, arabic = false): Promise<AIResponse> {
  const fallback = arabic
    ? "المساعد الذكي غير متاح حاليًا. حاول مجددًا أو تواصل مع مسؤول المتجر."
    : "The AI assistant is temporarily unavailable. Try again or contact the store administrator.";
  let response: Response;
  try {
    response = await apiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(fallback);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    // Only safe server-generated messages; never display validation payloads or raw provider errors.
    throw new Error(typeof result?.detail === "string" && response.status < 500
      ? result.detail : fallback);
  }
  return result as AIResponse;
}

export function askBusiness(message: string, history: HistoryMessage[], image?: ImageInput) {
  return request("/api/ai/ask", { message, history: history.slice(-10), ...(image ? { image } : {}) },
    /[\u0600-\u06ff]/.test(message || history.at(-1)?.content || ""));
}

export function generateDraft(conversationId: number, messageId: number, message: string) {
  return request(`/api/ai/conversations/${conversationId}/generate`, { message_id: messageId },
    /[\u0600-\u06ff]/.test(message));
}

export async function readProductImage(file: File): Promise<ImageInput> {
  if (file.size > 2 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG or WebP image up to 2 MB. / اختاري صورة حتى 2 ميغابايت.");
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Unable to read image / تعذرت قراءة الصورة"));
    reader.readAsDataURL(file);
  });
  return { mime_type: file.type as ImageInput["mime_type"], data };
}
