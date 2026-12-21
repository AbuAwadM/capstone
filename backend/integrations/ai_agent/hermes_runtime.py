"""Restricted Hermes runtime for OmniShop."""

import os
import hashlib

from threading import Lock

from .guardrails import (
    ActorContext,
    get_allowed_tools,
    validate_message,
    detect_prompt_injection,
)

from .prompts import build_system_prompt
from .response_safety import leaks_instructions

from .hermes_adapter import (
    register_business_tools,
    actor_scope,
)


_runtime_lock = Lock()

DEFAULT_MODEL = "openrouter/free"
MAX_ITERATIONS = 5


class HermesRuntimeError(RuntimeError):
    """Raised when the restricted runtime cannot operate safely."""


def create_agent(actor: ActorContext):
    """Create a fresh Hermes agent with role-specific tools."""

    api_key = os.environ.get("OPENROUTER_API_KEY")

    if not api_key:
        raise HermesRuntimeError("OpenRouter API key is not configured.")

    if not os.environ.get("HERMES_HOME"):
        raise HermesRuntimeError("Dedicated Hermes configuration is required.")

    from run_agent import AIAgent
    from tools.toolsets import create_custom_toolset

    register_business_tools()

    allowed = sorted(get_allowed_tools(actor))

    if not allowed:
        raise PermissionError("No business tools are authorized.")

    fingerprint = hashlib.sha256(",".join(allowed).encode()).hexdigest()[:16]

    toolset_name = f"omnishop_{fingerprint}"

    create_custom_toolset(
        name=toolset_name,
        description="Authorized OmniShop business tools",
        tools=allowed,
    )

    agent = AIAgent(
        provider="openrouter",
        base_url="https://openrouter.ai/api/v1",
        api_key=api_key,
        model=os.environ.get("OMNISHOP_MODEL", DEFAULT_MODEL),
        enabled_toolsets=[toolset_name],
        ephemeral_system_prompt=build_system_prompt(actor),
        quiet_mode=True,
        verbose_logging=False,
        skip_context_files=True,
        skip_memory=True,
        skip_background_review=True,
        save_trajectories=False,
        checkpoints_enabled=False,
        max_iterations=MAX_ITERATIONS,
        run_budget_seconds=60,
    )

    expected = set(allowed)
    actual = set(agent.valid_tool_names)

    exposed = {item["function"]["name"] for item in agent.tools}

    if actual != expected or exposed != expected:
        raise HermesRuntimeError("Hermes tool isolation check failed.")

    return agent


def run_hermes(
    actor: ActorContext,
    message: str,
    history: list[dict] | None = None,
) -> str:
    """Generate a reply using restricted Hermes business tools."""

    message = validate_message(message)

    safe_history = []

    for item in (history or [])[-10:]:
        if not isinstance(item, dict):
            continue

        role = item.get("role")
        content = item.get("content")

        if (
            role in {"user", "assistant"}
            and isinstance(content, str)
            and not detect_prompt_injection(content)
            and not (role == "assistant" and leaks_instructions(content, actor))
        ):
            safe_history.append(
                {
                    "role": role,
                    "content": content[:2000],
                }
            )

    with _runtime_lock:
        with actor_scope(actor):
            agent = create_agent(actor)

            result = agent.run_conversation(
                user_message=message,
                conversation_history=safe_history,
            )

            if not isinstance(result, dict):
                raise HermesRuntimeError("Invalid Hermes response.")

            if result.get("failed"):
                raise HermesRuntimeError("Hermes request failed.")

            reply = result.get("final_response")

            if not isinstance(reply, str) or not reply.strip():
                raise HermesRuntimeError("Hermes returned no valid response.")

            return reply.strip()
