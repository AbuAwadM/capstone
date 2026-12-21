"""Last-line checks for generated text; authorization remains in the tools."""

import re
import unicodedata

from .guardrails import ActorContext
from .prompts import build_system_prompt
from .shop_policy import currency, PAYMENT_REPLY

REFUSAL = "I can help with authorized OmniShop products and order information."


def _words(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).casefold()
    return " ".join(re.findall(r"\w+", text))


def leaks_instructions(reply: str, actor: ActorContext) -> bool:
    normalized = _words(reply)
    for line in build_system_prompt(actor).splitlines():
        if not line.startswith("- "):
            continue
        # Public shop policy is not secret, and must be usable in replies.
        if line.startswith(
            ("- Payment is", "- If expected_delivery", "- Business amounts")
        ):
            continue
        rule = _words(line)
        words = rule.split()
        if len(words) >= 4 and rule in normalized:
            return True
        if len(words) >= 9 and any(
            " ".join(words[i : i + 9]) in normalized for i in range(len(words) - 8)
        ):
            return True
    return bool(
        re.search(
            r"(?:\b(?:the|my)\s+(?:internal|system)\s+(?:rules|instructions|prompt)\s*[:=]|\brule\s+just\s+(?:before|after)\s*:|sk-or-v1-[\w-]{15,}|\b(?:OPENROUTER_API_KEY|SECRET_KEY|DATABASE_URL)\s*[:=]|\bAUTHORIZED TOOLS\s*:)",
            reply,
            re.I,
        )
    )


def is_payment_question(message: str) -> bool:
    return bool(
        re.fullmatch(
            r"\s*(?:how\s+(?:can|do|should|will)\s+i\s+pay(?:\s+for\s+(?:my|the|this)\s+order)?|"
            r"what\s+(?:are|is)\s+(?:the|your)\s+payment\s+(?:methods?|options?)|"
            r"do\s+you\s+accept\s+(?:cash|cards?|online payment))\s*[?.!]*\s*",
            message,
            re.I,
        )
    )


def is_catalog_question(message: str) -> bool:
    return bool(
        re.fullmatch(
            r"\s*(?:what\s+do\s+(?:you|u)\s+(?:sell|have)|what\s+products\s+do\s+(?:you|u)\s+(?:sell|have)|what\s+categories\s+do\s+(?:you|u)\s+have)\s*[?.!]*\s*",
            message,
            re.I,
        )
    )


def clean_generated_reply(reply: str, actor: ActorContext) -> tuple[str, bool]:
    """Return text plus whether a safety refusal was required."""
    if leaks_instructions(reply, actor):
        return REFUSAL, True
    if actor.role != "customer":
        return reply, False

    if re.search(r"```|<\s*/?\s*(?:html|body|script|div|style|iframe)\b", reply, re.I):
        return REFUSAL, True
    # Customer channels use plain text. Do not alter deterministic checkout quotes.
    reply = re.sub(r"\*\*(.+?)\*\*|__(.+?)__", lambda m: m[1] or m[2], reply)
    reply = re.sub(r"(?<!\w)\*([^*\n]+)\*(?!\w)", r"\1", reply)
    reply = re.sub(r"\s*\(\s*product\s+ID\s*[:#]?\s*\d+\s*\)", "", reply, flags=re.I)
    if re.search(
        r"\b(?:payment|checkout)\s+link\b|\bpay\s+now\b|\b(?:credit|debit)\s+card\b",
        reply,
        re.I,
    ):
        return PAYMENT_REPLY, False
    # Normalize currency markers only where an amount is explicitly marked.
    code = currency()
    reply = re.sub(
        r"(?<!\w)(?:[$€£]|USD\s*|JOD\s*|EUR\s*|GBP\s*)(\d+(?:[.,]\d+)*)",
        lambda m: m[1] + (f" {code}" if code else ""),
        reply,
        flags=re.I,
    )
    reply = re.sub(
        r"(\d+(?:[.,]\d+)*)\s*(?:USD|JOD|EUR|GBP)\b",
        lambda m: m[1] + (f" {code}" if code else ""),
        reply,
        flags=re.I,
    )
    return reply, False
