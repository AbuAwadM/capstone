"""Main OmniShop AI Agent service."""

import logging
import time
import os

from .guardrails import (
    ActorContext,
    validate_message,
    evaluate_customer_message,
    detect_prompt_injection,
)

from .conversation_safety import (
    verify_current_message,
    count_previous_abuse,
    pause_customer_ai,
)

from .checkout import is_confirmation, checkout_scope, confirm_order
from .response_safety import (
    clean_generated_reply,
    is_payment_question,
    is_catalog_question,
)
from .tools import execute_tool
from .shop_policy import PAYMENT_REPLY
from .memory import get_conversation_context
from .hermes_runtime import run_hermes
from .data_access import fetch_conversation_state


logger = logging.getLogger(__name__)


def build_response(
    reply: str | None,
    action: str,
    ai_mode: str | None = None,
    abuse_count: int = 0,
) -> dict:
    """Return a consistent integration response."""

    return {
        "reply": reply,
        "action": action,
        "ai_mode": ai_mode,
        "abuse_count": abuse_count,
        "pause_requested": action == "pause_ai",
        "requires_review": (ai_mode == "review_first" and reply is not None),
    }


def ask_agent(
    actor: ActorContext,
    message: str,
    conversation_id: int | None = None,
    current_message_id: int | None = None,
    *,
    admin_history: list[dict] | None = None,
) -> dict:
    """Process an authenticated OmniShop AI request."""

    if not isinstance(actor, ActorContext):
        raise PermissionError("Authenticated actor required.")

    message = validate_message(message)

    if admin_history is not None and actor.role != "admin":
        raise PermissionError("Admin history is restricted to administrators.")

    history = admin_history or []
    ai_mode = None
    abuse_count = 0

    if actor.role == "customer":
        if type(conversation_id) is not int or conversation_id <= 0:
            raise ValueError("A valid conversation ID is required.")

        if type(current_message_id) is not int or current_message_id <= 0:
            raise ValueError("A valid current message ID is required.")

        verify_current_message(
            conversation_id=conversation_id,
            customer_id=actor.customer_id,
            message_id=current_message_id,
            message=message,
        )

        context = get_conversation_context(
            conversation_id=conversation_id,
            customer_id=actor.customer_id,
            current_message_id=current_message_id,
        )

        ai_mode = context["state"]["ai_mode"]

        if not context["can_respond"]:
            return build_response(
                reply=None,
                action="ai_unavailable",
                ai_mode=ai_mode,
            )

        history = context["history"]
        abuse_count = count_previous_abuse(
            conversation_id=conversation_id,
            customer_id=actor.customer_id,
            before_message_id=current_message_id,
        )

        decision = evaluate_customer_message(
            message,
            previous_abuse_count=abuse_count,
        )

        abuse_count = decision["abuse_count"]

        if not decision["allowed"]:
            if decision["action"] == "pause_ai":
                paused = pause_customer_ai(
                    conversation_id=conversation_id,
                    customer_id=actor.customer_id,
                )

                if not paused:
                    return build_response(
                        reply=None,
                        action="ai_unavailable",
                        ai_mode=ai_mode,
                        abuse_count=abuse_count,
                    )

            return build_response(
                reply=decision["reply"],
                action=decision["action"],
                ai_mode=ai_mode,
                abuse_count=abuse_count,
            )

    elif detect_prompt_injection(message):
        return build_response(
            reply=("I can assist with authorized OmniShop business information."),
            action="reject_request",
        )

    action = "reply"
    start = time.monotonic()
    try:
        if actor.role == "customer" and is_confirmation(message):
            reply = confirm_order(
                actor.customer_id, conversation_id, current_message_id
            )
        elif actor.role == "customer" and is_payment_question(message):
            reply = PAYMENT_REPLY
        elif actor.role == "customer" and is_catalog_question(message):
            categories = execute_tool(actor, "list_categories", {})["categories"]
            reply = (
                "We sell products in these categories: " + ", ".join(categories) + "."
                if categories
                else "No product categories are currently available."
            )
        elif actor.role == "customer":
            with checkout_scope(
                actor.customer_id, conversation_id, current_message_id
            ) as checkout:
                reply = run_hermes(actor=actor, message=message, history=history)
                if checkout.quote_reply is not None:
                    reply = checkout.quote_reply
                else:
                    reply, blocked = clean_generated_reply(reply, actor)
                    if blocked:
                        action = "reject_request"
        else:
            reply = run_hermes(actor=actor, message=message, history=history)
            reply, blocked = clean_generated_reply(reply, actor)
            if blocked:
                action = "reject_request"

    except Exception as error:
        logger.warning(
            "OmniShop AI runtime failed: %s",
            type(error).__name__,
        )

        return build_response(
            reply=(
                "Automated assistance is temporarily "
                "unavailable. Please try again later."
            ),
            action="runtime_error",
            ai_mode=ai_mode,
            abuse_count=abuse_count,
        )

    finally:
        logger.info(
            "OmniShop AI model=%s role=%s elapsed_ms=%d",
            os.getenv("OMNISHOP_MODEL", "openrouter/free"),
            actor.role,
            (time.monotonic() - start) * 1000,
        )

    if actor.role == "customer":
        latest_state = fetch_conversation_state(
            conversation_id=conversation_id,
            customer_id=actor.customer_id,
        )

        if (
            latest_state is None
            or latest_state["status"] == "closed"
            or latest_state["ai_paused"]
            or current_message_id <= latest_state.get("reset_through_message_id", 0)
        ):
            return build_response(
                reply=None,
                action="ai_unavailable",
                ai_mode=ai_mode,
            )

        ai_mode = latest_state["ai_mode"]

    return build_response(
        reply=reply,
        action=action,
        ai_mode=ai_mode,
        abuse_count=abuse_count,
    )
