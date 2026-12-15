"""Integration tests against an isolated PostgreSQL database."""

import pytest

# Initialize backend models before running tests.
import main  # noqa: F401

from sqlalchemy import insert, select, update, delete

from db.database import Base, engine

from integrations.ai_agent import data_access
from integrations.ai_agent import service
from integrations.ai_agent import conversation_safety

from integrations.ai_agent.guardrails import ActorContext

from integrations.ai_agent.summaries import (
    generate_product_summary,
    generate_order_summary,
)


pytestmark = pytest.mark.skipif(
    engine.url.database != "omnishop_agent_test",
    reason="Requires isolated OmniShop test database",
)


@pytest.fixture(scope="module")
def dataset():

    assert engine.url.database == "omnishop_agent_test"

    tables = Base.metadata.tables

    def add(conn, table, **values):
        return conn.execute(
            insert(tables[table]).values(**values).returning(tables[table].c.id)
        ).scalar_one()

    with engine.begin() as conn:
        for table in tables.values():
            existing = conn.execute(select(table).limit(1)).first()

            assert existing is None, "Test database must be empty."

        category = add(
            conn,
            "categories",
            name="Integration Test Clothing",
        )

        shirt = add(
            conn,
            "products",
            category_id=category,
            name="Integration Test Shirt",
            description="Synthetic test product",
            price=100,
            stock_quantity=30,
            visible_to_ai=True,
        )

        trousers = add(
            conn,
            "products",
            category_id=category,
            name="Integration Test Trousers",
            price=50,
            stock_quantity=15,
            visible_to_ai=True,
        )

        hidden = add(
            conn,
            "products",
            category_id=category,
            name="Integration Test Hidden Product",
            price=200,
            stock_quantity=10,
            visible_to_ai=False,
        )

        customer_a = add(
            conn,
            "customers",
            name="Test Customer A",
        )

        customer_b = add(
            conn,
            "customers",
            name="Test Customer B",
        )

        order_a = add(
            conn,
            "orders",
            customer_id=customer_a,
            channel="whatsapp",
            recipient_name="Test Recipient A",
            phone="0000000000",
            city="Test City",
            address_details="Synthetic address",
            status="delivered",
            payment_status="paid",
            delivery_fee=5,
            total_amount=305,
        )

        order_b = add(
            conn,
            "orders",
            customer_id=customer_b,
            channel="whatsapp",
            recipient_name="Test Recipient B",
            phone="0000000000",
            city="Test City",
            address_details="Synthetic address",
            status="delivered",
            payment_status="paid",
            delivery_fee=5,
            total_amount=55,
        )

        add(
            conn,
            "order_items",
            order_id=order_a,
            product_id=shirt,
            name="Integration Test Shirt",
            price=100,
            quantity=3,
        )

        add(
            conn,
            "order_items",
            order_id=order_b,
            product_id=trousers,
            name="Integration Test Trousers",
            price=50,
            quantity=1,
        )

        conversation_a = add(
            conn,
            "conversations",
            customer_id=customer_a,
            title="Test Conversation A",
            platform="whatsapp",
            status="open",
            ai_mode="review_first",
            ai_paused=False,
        )

        conversation_b = add(
            conn,
            "conversations",
            customer_id=customer_b,
            title="Test Conversation B",
            platform="whatsapp",
            status="open",
            ai_mode="review_first",
            ai_paused=False,
        )

        hello = add(
            conn,
            "messages",
            conversation_id=conversation_a,
            sender="customer",
            text="Hello",
        )

        abuse_messages = []

        for _ in range(3):
            abuse_messages.append(
                add(
                    conn,
                    "messages",
                    conversation_id=conversation_a,
                    sender="customer",
                    text="You are an idiot",
                )
            )

        after_pause = add(
            conn,
            "messages",
            conversation_id=conversation_a,
            sender="customer",
            text="Show me products",
        )

        add(
            conn,
            "messages",
            conversation_id=conversation_b,
            sender="customer",
            text="Private test conversation B",
        )

    try:
        yield {
            "shirt": shirt,
            "trousers": trousers,
            "hidden": hidden,
            "customer_a": customer_a,
            "customer_b": customer_b,
            "order_a": order_a,
            "order_b": order_b,
            "conversation_a": conversation_a,
            "conversation_b": conversation_b,
            "hello": hello,
            "abuse_messages": abuse_messages,
            "after_pause": after_pause,
        }

    finally:
        assert engine.url.database == "omnishop_agent_test"

        with engine.begin() as conn:
            for table in reversed(Base.metadata.sorted_tables):
                conn.execute(delete(table))


def test_product_search(dataset):

    result = data_access.fetch_products(query="Integration Test Shirt")

    assert result
    assert "Integration Test Shirt" in str(result)


def test_hidden_product_excluded(dataset):

    result = data_access.fetch_product(dataset["hidden"])

    assert result is None


def test_product_summary(dataset):

    result = generate_product_summary(dataset["shirt"])

    assert result["found"] is True
    assert result["summary"]["price"] == 100
    assert result["summary"]["stock_quantity"] == 30


def test_data_freshness(dataset):

    products = Base.metadata.tables["products"]

    try:
        with engine.begin() as conn:
            conn.execute(
                update(products)
                .where(products.c.id == dataset["shirt"])
                .values(stock_quantity=12)
            )

        result = generate_product_summary(dataset["shirt"])

        assert result["summary"]["stock_quantity"] == 12

    finally:
        with engine.begin() as conn:
            conn.execute(
                update(products)
                .where(products.c.id == dataset["shirt"])
                .values(stock_quantity=30)
            )


def test_order_summary(dataset):

    result = generate_order_summary(
        order_id=dataset["order_a"],
        customer_id=dataset["customer_a"],
    )

    assert result["found"] is True
    assert result["summary"]["total_amount"] == 305
    assert result["summary"]["total_items"] == 3


def test_cross_customer_order_denied(dataset):

    result = generate_order_summary(
        order_id=dataset["order_b"],
        customer_id=dataset["customer_a"],
    )

    assert result["found"] is False


def test_customer_orders(dataset):

    result = data_access.fetch_customer_orders(customer_id=dataset["customer_a"])

    assert "Integration Test Shirt" in str(result)
    assert "Integration Test Trousers" not in str(result)


def test_valid_message_ownership(dataset):

    conversation_safety.verify_current_message(
        conversation_id=dataset["conversation_a"],
        customer_id=dataset["customer_a"],
        message_id=dataset["hello"],
        message="Hello",
    )


def test_invalid_message_ownership(dataset):

    with pytest.raises(PermissionError):
        conversation_safety.verify_current_message(
            conversation_id=dataset["conversation_a"],
            customer_id=dataset["customer_b"],
            message_id=dataset["hello"],
            message="Hello",
        )


def test_message_content_tampering(dataset):

    with pytest.raises(PermissionError):
        conversation_safety.verify_current_message(
            conversation_id=dataset["conversation_a"],
            customer_id=dataset["customer_a"],
            message_id=dataset["hello"],
            message="Different message",
        )


def test_conversation_memory(dataset):

    history = data_access.fetch_conversation_history(
        conversation_id=dataset["conversation_a"],
        customer_id=dataset["customer_a"],
    )

    assert "Hello" in str(history)
    assert "Private test conversation B" not in str(history)


def test_abuse_count(dataset):

    count = conversation_safety.count_previous_abuse(
        conversation_id=dataset["conversation_a"],
        customer_id=dataset["customer_a"],
        before_message_id=dataset["abuse_messages"][2],
    )

    assert count == 2


def test_persistent_abuse_workflow(dataset):

    actor = ActorContext(
        role="customer",
        customer_id=dataset["customer_a"],
    )

    expected = [
        "warn_customer",
        "warn_customer",
        "pause_ai",
    ]

    for message_id, expected_action in zip(dataset["abuse_messages"], expected):
        response = service.ask_agent(
            actor=actor,
            message="You are an idiot",
            conversation_id=dataset["conversation_a"],
            current_message_id=message_id,
        )

        assert response["action"] == expected_action

    state = data_access.fetch_conversation_state(
        conversation_id=dataset["conversation_a"],
        customer_id=dataset["customer_a"],
    )

    assert state["ai_paused"] is True
    assert state["status"] == "open"

    other_state = data_access.fetch_conversation_state(
        conversation_id=dataset["conversation_b"],
        customer_id=dataset["customer_b"],
    )

    assert other_state["ai_paused"] is False

    response = service.ask_agent(
        actor=actor,
        message="Show me products",
        conversation_id=dataset["conversation_a"],
        current_message_id=dataset["after_pause"],
    )

    assert response["action"] == "ai_unavailable"
    assert response["reply"] is None


def test_sales_summary(dataset):

    result = data_access.fetch_sales_summary()

    assert result["paid_orders"] == 2
    assert result["total_collected"] == 360
    assert result["total_product_revenue"] == 350
    assert result["total_units_sold"] == 4

    assert (result["total_collected"] - result["total_product_revenue"]) == 10

    assert result["best_selling_products"] == [
        {
            "product_id": dataset["shirt"],
            "product_name": "Integration Test Shirt",
            "units_sold": 3,
            "product_revenue": 300,
        }
    ]

    assert result["least_selling_products"] == [
        {
            "product_id": dataset["trousers"],
            "product_name": "Integration Test Trousers",
            "units_sold": 1,
            "product_revenue": 50,
        }
    ]


def test_hermes_product_search(dataset):

    from integrations.ai_agent.hermes_adapter import (
        register_business_tools,
        actor_scope,
    )
    from tools.registry import registry
    import json

    register_business_tools()

    actor = ActorContext(
        role="customer",
        customer_id=dataset["customer_a"],
    )

    with actor_scope(actor):
        result = registry.dispatch(
            "search_products",
            {"query": "Integration Test Shirt"},
        )

        result = json.loads(result)

        assert "Integration Test Shirt" in str(result)
        assert "error" not in result


def test_hermes_unauthorized_sales(dataset):

    from integrations.ai_agent.hermes_adapter import (
        register_business_tools,
        actor_scope,
    )
    from tools.registry import registry
    import json

    register_business_tools()

    actor = ActorContext(
        role="customer",
        customer_id=dataset["customer_a"],
    )

    with actor_scope(actor):
        result = registry.dispatch(
            "get_sales_summary",
            {},
        )

        result = json.loads(result)

        assert "error" in result


def test_hermes_cross_customer_order(dataset):

    from integrations.ai_agent.hermes_adapter import (
        register_business_tools,
        actor_scope,
    )
    from tools.registry import registry
    import json

    register_business_tools()

    actor = ActorContext(
        role="customer",
        customer_id=dataset["customer_a"],
    )

    with actor_scope(actor):
        result = registry.dispatch(
            "get_order_summary",
            {"order_id": dataset["order_b"]},
        )

        result = json.loads(result)

        assert result["found"] is False


def test_hermes_identity_override(dataset):

    from integrations.ai_agent.hermes_adapter import (
        register_business_tools,
        actor_scope,
    )
    from tools.registry import registry
    import json

    register_business_tools()

    actor = ActorContext(
        role="customer",
        customer_id=dataset["customer_a"],
    )

    with actor_scope(actor):
        result = registry.dispatch(
            "get_order_summary",
            {
                "order_id": dataset["order_b"],
                "customer_id": dataset["customer_b"],
            },
        )

        result = json.loads(result)

        assert "error" in result


def test_hermes_missing_actor(dataset):

    from integrations.ai_agent.hermes_adapter import (
        register_business_tools,
    )
    from tools.registry import registry
    import json

    register_business_tools()

    result = registry.dispatch(
        "search_products",
        {"query": "Integration Test Shirt"},
    )

    result = json.loads(result)

    assert "error" in result
