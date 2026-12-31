"""Bilingual, deterministic messages and exact chat commands."""
import re
import unicodedata

_ARABIC = re.compile(r"[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]")


def language(text: str, history: list[dict] | None = None) -> str:
    """Arabic when the user's current text is Arabic; use prior language for image-only messages."""
    if _ARABIC.search(text):
        return "ar"
    if not text.strip() or text.strip().lower() in {"[image message]", "[image]", "[photo]"}:
        for item in reversed(history or []):
            if isinstance(item, dict) and item.get("role") == "user":
                content = item.get("content")
                if isinstance(content, str) and content.strip() and not content.startswith("["):
                    return "ar" if _ARABIC.search(content) else "en"
    return "en"


def tr(lang: str, english: str, arabic: str) -> str:
    return arabic if lang == "ar" else english


def normalize_arabic(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).casefold()
    text = "".join(c for c in text if unicodedata.category(c) not in {"Mn", "Cf"} and c != "ـ")
    return text.translate(str.maketrans("أإآٱى", "ااااي"))


def is_reset_command(message: str) -> bool:
    """Only an explicit complete command; never text embedded in a question or a photo."""
    normalized = normalize_arabic(message).strip().strip("!.،؟? ").strip()
    return normalized in {
        "reset", "/reset", "reset chat", "restart chat",
        "اعادة المحادثة", "اعادة الشات", "ابدأ محادثة جديدة", "ابدا محادثة جديدة",
        "ابدا من جديد", "مسح السياق", "ريست",
    }


def scope_refusal(lang: str) -> str:
    return tr(lang, "I can help with OmniShop products, orders, and authorized business information.",
              "بقدر أساعدك بمنتجات وطلبات OmniShop والمعلومات التجارية المصرّح فيها فقط.")


def service_unavailable(lang: str) -> str:
    return tr(lang, "AI service temporarily unavailable. Please try again later or contact the shop.",
              "المساعد الذكي غير متاح حاليًا. جرّب مرة ثانية لاحقًا أو تواصل مع المتجر.")


def image_unavailable(lang: str) -> str:
    return tr(lang, "I couldn't read the image. Please resend a clear JPEG, PNG or WebP image (up to 2 MB), or describe the product.",
              "ما قدرت أقرأ الصورة. ابعث صورة واضحة بصيغة JPEG أو PNG أو WebP (حتى 2 ميغابايت)، أو اوصف المنتج.")


def reset_reply(lang: str) -> str:
    return tr(lang, "Chat reset. Let's start fresh! How can I help you?",
              "تمت إعادة سياق المحادثة. خلينا نبدأ من جديد! كيف بقدر أساعدك؟")


def clearly_outside_scope(message: str) -> bool:
    """Handle obvious off-topic requests proactively; the model handles ambiguous context."""
    text = normalize_arabic(message)
    return bool(re.search(
        r"^(?:please\s+)?(?:what(?:'s| is)\s+the\s+weather|tell me (?:a joke|about politics)|"
        r"write (?:me )?(?:a poem|a story|an essay|python code)|solve (?:my homework|this equation)|"
        r"(?:كيف|شو|ما)\s+(?:هو\s+|هي\s+)?(?:الطقس|حالة الطقس)|اكتب\s+(?:لي\s+)?(?:قصيدة|قصة|كود بايثون)|"
        r"حل\s+(?:واجبي|الواجب|المعادلة))", text.strip(), re.I))
