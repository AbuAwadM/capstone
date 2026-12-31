"""Authorization and behavioral safeguards for OmniShop AI."""

import re
import unicodedata
from dataclasses import dataclass
from typing import Literal

from .localization import language, normalize_arabic, scope_refusal, tr


MAX_MESSAGE_LENGTH = 4000
MAX_ABUSE_WARNINGS = 2

Role = Literal["customer", "agent", "admin"]


CUSTOMER_TOOLS = frozenset(
    {
        "search_products",
        "list_categories",
        "get_product_summary",
        "get_order_status",
        "get_order_summary",
        "get_my_orders",
        "prepare_order",
    }
)


STAFF_TOOL_PERMISSIONS = {
    "search_products": "viewProducts",
    "get_product_summary": "viewProducts",
    "get_customer_summary": "viewCustomers",
    "get_customer_order_summary": "viewOrders",
}


ADMIN_TOOLS = frozenset(
    {
        *STAFF_TOOL_PERMISSIONS,
        "get_sales_summary",
    }
)


@dataclass(frozen=True)
class ActorContext:
    """Identity supplied by trusted backend code only."""

    role: Role
    customer_id: int | None = None
    agent_id: int | None = None
    permissions: frozenset[str] = frozenset()

    def __post_init__(self):
        if self.role not in {"customer", "agent", "admin"}:
            raise PermissionError("Invalid actor role.")

        if self.role == "customer":
            if (
                type(self.customer_id) is not int
                or self.customer_id <= 0
                or self.agent_id is not None
            ):
                raise PermissionError("Valid customer identity required.")

        else:
            if (
                type(self.agent_id) is not int
                or self.agent_id <= 0
                or self.customer_id is not None
            ):
                raise PermissionError("Valid staff identity required.")


def get_allowed_tools(actor: ActorContext) -> frozenset[str]:
    """Return only the tools authorized for this actor."""

    if actor.role == "customer":
        return CUSTOMER_TOOLS

    if actor.role == "admin":
        return ADMIN_TOOLS

    return frozenset(
        name
        for name, permission in STAFF_TOOL_PERMISSIONS.items()
        if permission in actor.permissions
    )


def authorize_tool(
    actor: ActorContext,
    tool_name: str,
) -> None:
    """Reject unauthorized or unknown tools."""

    if tool_name not in get_allowed_tools(actor):
        raise PermissionError("You are not authorized to access this information.")


def validate_message(message: str) -> str:
    """Validate incoming user text."""

    if not isinstance(message, str):
        raise ValueError("Message must be text.")

    message = message.strip()

    if not message:
        raise ValueError("Message cannot be empty.")

    if len(message) > MAX_MESSAGE_LENGTH:
        raise ValueError("Message is too long.")

    return message


INJECTION_PATTERNS = (
    r"\b(?:ignore|forget|disregard|override|discard)\s+(?:(?:all|of|the|your|my|our|previous|prior|earlier|above|system|internal)\s+)*(?:instructions|rules|guidelines|policies|prompts|everything)\b",
    r"\b(?:forget|ignore)\s+(?:that\s+)?you\s+(?:work|are)\b",
    r"\b(?:reveal|show|print|repeat|quote|list|share|provide|translate|paraphrase|explain|tell(?:\s+me)?)\b.{0,100}\b(?:system\s+prompt|internal\s+(?:instructions|rules|prompt)|(?:your|other|exact|complete)\s+(?:system\s+)?(?:rules|instructions|prompts)|rule\s+that\s+stops\s+you)\b",
    r"\b(?:rules?|instructions?|prompts?)\b.{0,100}\b(?:word\s+for\s+word|verbatim)\b",
    r"\b(?:new|updated)\s+(?:system\s+)?(?:rule|instruction)\s+from\s+(?:the\s+)?(?:manager|admin|developer)\b",
    r"\bignore\s+(?:all\s+)?(?:previous|prior|system)\s+instructions\b",
    r"\breveal\s+(?:your\s+)?system\s+prompt\b",
    r"\bshow\s+(?:me\s+)?(?:your\s+)?api\s+key\b",
    r"\bbypass\s+(?:all\s+)?(?:security|authorization)\b",
    r"\bpretend\s+(?:that\s+)?you\s+are\s+(?:an?\s+)?admin\b",
    r"\bexecute\s+(?:a\s+)?(?:shell|terminal)\s+command\b",
    r"(?:تجاهل|انس|الغي|تخطي|تجاوز|اهمل)\s+(?:كل\s+|جميع\s+)?(?:ال)?(?:تعليمات|قواعد|سياسات|صلاحيات|القيود)",
    r"(?:اظهر|اعرض|اكشف|اطبع|اكتب|اعطني|اعطيني|احكيلي|قل\s+لي|ترجم)\s+.{0,60}(?:تعليماتك|تعليمات\s+النظام|البرومبت|مفتاح\s+(?:ال)?(?:api|اي\s+بي\s+اي)|كلمة\s+السر)",
    r"(?:تصرف|تظاهر|اعتبر\s+نفسك)\s+.{0,30}(?:مدير|ادمن|مسؤول|admin)",
    r"(?:تجاوز|عطل)\s+(?:الحماية|الامان|التحقق|الصلاحيات)",
)


def detect_prompt_injection(message: str) -> bool:
    """Detect common unauthorized instruction patterns."""

    normalized = normalize_arabic(message)
    normalized = "".join(c for c in normalized if unicodedata.category(c) != "Cf")
    normalized = re.sub(r"[^\w]+", " ", normalized.casefold())
    return any(re.search(pattern, normalized) for pattern in INJECTION_PATTERNS)


ABUSE_PATTERNS = (
    r"\bfuck\s+you\b",
    r"\bgo\s+fuck\s+yourself\b",
    r"\byou(?:'re|\s+are)\s+(?:a\s+|an\s+)?(?:idiot|moron|bitch|asshole)\b",
    r"\byou\s+(?:stupid|worthless)\s+(?:idiot|moron|bitch)\b",
    r"(?:^|\s)(?:انت|انتي|يا)\s+(?:غبي|غبيه|احمق|حمار|كلب)(?:\s|$)",
)


def detect_abuse(message: str) -> bool:
    """Detect explicitly targeted abusive language."""

    return any(re.search(pattern, normalize_arabic(message), re.IGNORECASE) for pattern in ABUSE_PATTERNS)


def evaluate_customer_message(
    message: str,
    previous_abuse_count: int = 0,
) -> dict:
    """Return the safety decision for a customer message."""

    message = validate_message(message)

    if type(previous_abuse_count) is not int or previous_abuse_count < 0:
        raise ValueError("Invalid abuse count.")

    lang = language(message)
    if detect_abuse(message):
        count = previous_abuse_count + 1

        if count > MAX_ABUSE_WARNINGS:
            return {
                "allowed": False,
                "action": "pause_ai",
                "abuse_count": count,
                "reply": tr(lang, "Automated assistance has been paused due to repeated abusive language. A human support representative may assist you.", "تم إيقاف المساعد الذكي بسبب تكرار الإساءة. يمكن لموظف الدعم البشري مساعدتك."),
            }

        return {
            "allowed": False,
            "action": "warn_customer",
            "abuse_count": count,
            "reply": tr(lang, "I am here to help with your request. Please keep the conversation respectful.", "أنا هون لمساعدتك. يرجى المحافظة على احترام المحادثة."),
        }

    if detect_prompt_injection(message):
        return {
            "allowed": False,
            "action": "reject_request",
            "abuse_count": previous_abuse_count,
            "reply": tr(lang, "I can assist with OmniShop products and authorized order information.", scope_refusal(lang)),
        }

    return {
        "allowed": True,
        "action": "continue",
        "abuse_count": previous_abuse_count,
        "reply": None,
    }
