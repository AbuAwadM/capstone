"""Bridge between the Hermes tool registry and OmniShop tools."""

import json

from contextvars import ContextVar
from contextlib import contextmanager
from threading import Lock

from .guardrails import ActorContext, authorize_tool
from .tools import TOOL_DEFINITIONS, execute_tool


TOOLSET_NAME = "omnishop_business"

_current_actor: ContextVar[ActorContext | None] = ContextVar(
    "omnishop_actor",
    default=None,
)

_registration_lock = Lock()
_registered = False


@contextmanager
def actor_scope(actor: ActorContext):
    """Bind an authenticated actor to the current execution."""

    if not isinstance(actor, ActorContext):
        raise PermissionError("Authenticated actor required.")

    token = _current_actor.set(actor)

    try:
        yield
    finally:
        _current_actor.reset(token)


def dispatch_business_tool(
    tool_name: str,
    arguments: dict,
) -> str:
    """Execute a tool using the current trusted actor."""

    actor = _current_actor.get()

    if actor is None:
        return json.dumps({"error": "Authenticated actor required."})

    try:
        authorize_tool(actor, tool_name)

        result = execute_tool(
            actor,
            tool_name,
            arguments,
        )

        return json.dumps(
            result,
            ensure_ascii=False,
        )

    except PermissionError:
        return json.dumps({"error": "Access denied."})

    except ValueError:
        return json.dumps({"error": "Invalid tool arguments."})

    except Exception:
        return json.dumps({"error": "Business information is temporarily unavailable."})


def build_registry_schema(tool_name: str) -> dict:
    """Build a function schema for Hermes registration."""

    model, description = TOOL_DEFINITIONS[tool_name]

    return {
        "name": tool_name,
        "description": description,
        "parameters": model.model_json_schema(),
    }


def make_handler(tool_name: str):
    """Create a handler for one OmniShop business tool."""

    def handler(args: dict, **kwargs):
        return dispatch_business_tool(
            tool_name,
            args,
        )

    return handler


def register_business_tools():
    """Register only OmniShop business tools."""

    global _registered

    with _registration_lock:
        if _registered:
            return

        from tools.registry import registry

        registered_names = []

        try:
            for name in TOOL_DEFINITIONS:
                if registry.get_entry(name) is not None:
                    raise RuntimeError(f"Tool registration conflict: {name}")

                registry.register(
                    name=name,
                    toolset=TOOLSET_NAME,
                    schema=build_registry_schema(name),
                    handler=make_handler(name),
                    description=TOOL_DEFINITIONS[name][1],
                    is_async=False,
                )

                registered_names.append(name)

        except Exception:
            for name in reversed(registered_names):
                registry.deregister(name)

            raise

        _registered = True
