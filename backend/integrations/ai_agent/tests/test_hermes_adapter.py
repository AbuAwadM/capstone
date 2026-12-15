import json

from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock

# Initialize backend models before running tests.
import main  # noqa: F401

from integrations.ai_agent.guardrails import ActorContext
from integrations.ai_agent import hermes_adapter as adapter


CUSTOMER = ActorContext(
    role="customer",
    customer_id=7,
)

ADMIN = ActorContext(
    role="admin",
    agent_id=1,
)


def test_missing_actor_is_rejected():
    result = json.loads(
        adapter.dispatch_business_tool(
            "search_products",
            {"query": "shirt"},
        )
    )

    assert "error" in result


def test_customer_sales_blocked():
    with adapter.actor_scope(CUSTOMER):
        result = json.loads(
            adapter.dispatch_business_tool(
                "get_sales_summary",
                {},
            )
        )

    assert result["error"] == "Access denied."


def test_unknown_tool_blocked():
    with adapter.actor_scope(ADMIN):
        result = json.loads(
            adapter.dispatch_business_tool(
                "terminal",
                {},
            )
        )

    assert result["error"] == "Access denied."


def test_actor_scope_is_reset():
    with adapter.actor_scope(CUSTOMER):
        assert adapter._current_actor.get() == CUSTOMER

    assert adapter._current_actor.get() is None


def test_nested_actor_scope():
    with adapter.actor_scope(CUSTOMER):
        with adapter.actor_scope(ADMIN):
            assert adapter._current_actor.get() == ADMIN

        assert adapter._current_actor.get() == CUSTOMER

    assert adapter._current_actor.get() is None


def test_verified_actor_passed_to_tool(monkeypatch):
    mock = Mock(return_value={"found": True})

    monkeypatch.setattr(
        adapter,
        "execute_tool",
        mock,
    )

    with adapter.actor_scope(CUSTOMER):
        result = json.loads(
            adapter.dispatch_business_tool(
                "get_order_summary",
                {"order_id": 25},
            )
        )

    assert result["found"] is True

    mock.assert_called_once_with(
        CUSTOMER,
        "get_order_summary",
        {"order_id": 25},
    )


def test_concurrent_actor_isolation():

    def run(customer_id):
        actor = ActorContext(
            role="customer",
            customer_id=customer_id,
        )

        with adapter.actor_scope(actor):
            return adapter._current_actor.get().customer_id

    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(run, [7, 12, 25, 30]))

    assert results == [7, 12, 25, 30]


def test_registry_schema():
    schema = adapter.build_registry_schema("get_order_summary")

    assert schema["name"] == "get_order_summary"
    assert "order_id" in schema["parameters"]["properties"]
    assert "customer_id" not in schema["parameters"]["properties"]


def test_invalid_arguments_blocked():
    with adapter.actor_scope(CUSTOMER):
        result = json.loads(
            adapter.dispatch_business_tool(
                "get_order_summary",
                {"order_id": -1},
            )
        )

    assert result["error"] == "Invalid tool arguments."
