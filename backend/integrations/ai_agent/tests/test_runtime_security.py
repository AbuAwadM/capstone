"""Verify identity propagation through Hermes worker threads."""

import json

import pytest

# Initialize backend models before running tests.
import main  # noqa: F401

from integrations.ai_agent.guardrails import ActorContext

from integrations.ai_agent.hermes_adapter import (
    actor_scope,
    register_business_tools,
)


def test_hermes_worker_identity_isolation(monkeypatch):

    pytest.importorskip("run_agent")

    from agent.daemon_pool import DaemonThreadPoolExecutor
    from tools.registry import registry
    from integrations.ai_agent import hermes_adapter

    register_business_tools()

    def fake_execute(actor, tool_name, arguments):
        return {
            "customer_id": actor.customer_id,
        }

    monkeypatch.setattr(
        hermes_adapter,
        "execute_tool",
        fake_execute,
    )

    def dispatch():
        return json.loads(
            registry.dispatch(
                "search_products",
                {"query": "shirt"},
            )
        )

    with DaemonThreadPoolExecutor(max_workers=1) as executor:
        with actor_scope(ActorContext(role="customer", customer_id=7)):
            first = executor.submit(dispatch).result(timeout=10)

        with actor_scope(ActorContext(role="customer", customer_id=8)):
            second = executor.submit(dispatch).result(timeout=10)

        anonymous = executor.submit(dispatch).result(timeout=10)

    assert first["customer_id"] == 7
    assert second["customer_id"] == 8
    assert "error" in anonymous
