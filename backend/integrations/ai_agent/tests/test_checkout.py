"""Checkout regression tests on an isolated temporary database (never production)."""

import pytest
import main  # noqa: F401 -- register ORM models
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from db.database import Base
from integrations.ai_agent import checkout, tools
from integrations.ai_agent.guardrails import ActorContext
from modules.conversations.models import Conversation, Message
from modules.customers.models import Customer
from modules.orders.models import Order
from modules.products.models import Category, Product


@pytest.fixture
def shop(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'checkout.db'}")
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False)
    monkeypatch.setattr(checkout, "SessionLocal", sessions)
    with sessions() as db:
        db.add_all(
            [
                Customer(id=1, name="A"),
                Customer(id=2, name="B"),
                Category(id=1, name="Clothes"),
            ]
        )
        db.flush()
        db.add_all(
            [
                Conversation(
                    id=1,
                    customer_id=1,
                    title="Test",
                    platform="whatsapp",
                    ai_mode="review_first",
                ),
                Conversation(id=2, customer_id=2, title="Other", platform="telegram"),
                Product(
                    id=1,
                    category_id=1,
                    name="Shirt",
                    price=100,
                    stock_quantity=7,
                    visible_to_ai=True,
                ),
                Product(
                    id=2,
                    category_id=1,
                    name="Hidden",
                    price=10,
                    stock_quantity=10,
                    visible_to_ai=False,
                ),
            ]
        )
        db.commit()
    yield sessions
    engine.dispose()


def add_message(shop, text, sender="customer", conversation_id=1):
    with shop() as db:
        row = Message(conversation_id=conversation_id, sender=sender, text=text)
        db.add(row)
        db.flush()
        message_id = row.id
        db.commit()
        return message_id


def args(product_id=1, quantity=2):
    return {
        "recipient_name": "Test Recipient",
        "phone": "0000000000",
        "city": "Test City",
        "address_details": "Test address",
        "items": [{"product_id": product_id, "quantity": quantity}],
    }


CUSTOMER = ActorContext(role="customer", customer_id=1)


def quote(shop, **kwargs):
    mid = add_message(shop, "I want to order.")
    with checkout.checkout_scope(1, 1, mid) as context:
        result = tools.execute_tool(CUSTOMER, "prepare_order", args(**kwargs))
        if result["prepared"]:
            assert context.quote_reply == result["quote"]
    return result


def confirm(shop, result):
    add_message(shop, result["quote"], sender="agent")
    mid = add_message(shop, "CONFIRM ORDER")
    return mid, checkout.confirm_order(1, 1, mid)


def no_orders(shop):
    with shop() as db:
        assert db.execute(select(Order)).scalars().all() == []
        assert db.get(Product, 1).stock_quantity == 7


def test_quote_does_not_create_order(shop):
    result = quote(shop)
    assert result["prepared"]
    assert "CONFIRM ORDER" in result["quote"]
    assert "Total: 203" in result["quote"]
    no_orders(shop)


def test_confirmation_creates_one_order_and_deducts_once(shop):
    result = quote(shop)
    mid, reply = confirm(shop, result)
    assert "placed successfully" in reply
    assert checkout.confirm_order(1, 1, mid) == reply
    with shop() as db:
        order = db.execute(select(Order)).scalar_one()
        assert order.customer_id == 1
        assert order.source == "ai"
        assert order.channel == "whatsapp"
        assert order.status == "pending"
        assert order.total_amount == 203
        assert order.order_items[0].quantity == 2
        assert db.get(Product, 1).stock_quantity == 5


def test_quote_must_have_been_sent_before_confirmation(shop):
    quote(shop)
    mid = add_message(shop, "CONFIRM ORDER")
    assert "new order quote" in checkout.confirm_order(1, 1, mid)
    no_orders(shop)


def test_edited_quote_cannot_be_confirmed(shop):
    result = quote(shop)
    add_message(shop, result["quote"].replace("203", "100"), sender="agent")
    mid = add_message(shop, "CONFIRM ORDER")
    assert "new order quote" in checkout.confirm_order(1, 1, mid)
    no_orders(shop)


def test_wrong_customer_cannot_confirm(shop):
    result = quote(shop)
    add_message(shop, result["quote"], sender="agent")
    mid = add_message(shop, "CONFIRM ORDER")
    with pytest.raises(PermissionError):
        checkout.confirm_order(2, 1, mid)
    no_orders(shop)


@pytest.mark.parametrize("product_id,quantity", [(1, 8), (2, 1), (999, 1)])
def test_unavailable_quote_does_not_disclose_stock(shop, product_id, quantity):
    result = quote(shop, product_id=product_id, quantity=quantity)
    assert result == {
        "prepared": False,
        "message": "One or more requested items are unavailable in the requested quantity.",
    }
    no_orders(shop)


def test_changed_price_requires_new_quote(shop):
    result = quote(shop)
    with shop() as db:
        db.get(Product, 1).price = 110
        db.commit()
    _, reply = confirm(shop, result)
    assert "price or delivery fee has changed" in reply
    no_orders(shop)


def test_stock_is_rechecked_before_commit(shop):
    result = quote(shop)
    with shop() as db:
        db.get(Product, 1).stock_quantity = 1
        db.commit()
    _, reply = confirm(shop, result)
    assert "No order was placed" in reply
    with shop() as db:
        assert db.execute(select(Order)).scalars().all() == []
        assert db.get(Product, 1).stock_quantity == 1


def test_paused_conversation_cannot_confirm(shop):
    result = quote(shop)
    add_message(shop, result["quote"], sender="agent")
    mid = add_message(shop, "CONFIRM ORDER")
    with shop() as db:
        db.get(Conversation, 1).ai_paused = True
        db.commit()
    with pytest.raises(PermissionError):
        checkout.confirm_order(1, 1, mid)
    no_orders(shop)


def test_model_cannot_supply_customer_id():
    payload = {**args(), "customer_id": 2}
    with pytest.raises(ValueError):
        tools.parse_arguments("prepare_order", payload)


def test_checkout_without_trusted_context_rejected():
    with pytest.raises(PermissionError):
        tools.execute_tool(CUSTOMER, "prepare_order", args())


def test_admin_cannot_prepare_customer_checkout():
    with pytest.raises(PermissionError):
        tools.execute_tool(
            ActorContext(role="admin", agent_id=1), "prepare_order", args()
        )


@pytest.mark.parametrize(
    "phrase", ["confirm", "CONFIRM ORDER*", "**confirm order**", "Confirm order!"]
)
def test_clear_confirmation_variants(shop, phrase):
    result = quote(shop)
    add_message(shop, result["quote"], sender="agent")
    mid = add_message(shop, phrase)
    assert "placed successfully" in checkout.confirm_order(1, 1, mid)


@pytest.mark.parametrize(
    "phrase",
    ["do not confirm", "confirm order and change price", "yes", "can I confirm?"],
)
def test_ambiguous_confirmation_rejected(phrase):
    assert not checkout.is_confirmation(phrase)


def test_intervening_message_requires_requote(shop):
    result = quote(shop)
    add_message(shop, result["quote"], sender="agent")
    add_message(shop, "When is delivery?")
    add_message(shop, "The shop will confirm the date.", sender="agent")
    mid = add_message(shop, "confirm")
    assert checkout.confirm_order(1, 1, mid) == result["quote"]
    no_orders(shop)
    _, reply = confirm(shop, result)
    assert "placed successfully" in reply


def test_reset_keeps_messages_and_invalidates_draft(shop, monkeypatch):
    from integrations.ai_agent import data_access
    from integrations.ai_agent.session_reset import reset_context

    monkeypatch.setattr(data_access, "SessionLocal", shop)
    result = quote(shop)
    cutoff = add_message(shop, result["quote"], sender="agent")
    other = add_message(shop, "Other customer", conversation_id=2)
    with shop() as db:
        assert reset_context(db, db.get(Conversation, 1)) == cutoff
        db.commit()
    assert data_access.fetch_conversation_history(1, 1) == []
    assert (
        data_access.fetch_conversation_history(2, 2)[0]["content"] == "Other customer"
    )
    assert (
        data_access.fetch_conversation_state(1, 1)["reset_through_message_id"] == cutoff
    )
    with shop() as db:
        assert db.get(Message, cutoff) is not None
        assert db.get(Message, other) is not None
    mid = add_message(shop, "CONFIRM ORDER")
    assert "no order awaiting" in checkout.confirm_order(1, 1, mid)
    no_orders(shop)
    assert data_access.fetch_conversation_history(1, 1)[0]["content"] == "CONFIRM ORDER"
    new_quote = quote(shop)
    assert "placed successfully" in confirm(shop, new_quote)[1]


def test_delivery_policy_configured(shop, monkeypatch):
    from integrations.ai_agent.shop_policy import delivery_date

    monkeypatch.setenv("OMNISHOP_DELIVERY_DAYS", "3")
    result = quote(shop)
    _, reply = confirm(shop, result)
    with shop() as db:
        order = db.execute(select(Order)).scalar_one()
        assert order.expected_delivery == delivery_date()
    assert str(delivery_date()) in reply


def test_categories_hide_empty_and_private(shop, monkeypatch):
    from integrations.ai_agent import data_access

    monkeypatch.setattr(data_access, "SessionLocal", shop)
    with shop() as db:
        db.add_all([Category(id=2, name="Private"), Category(id=3, name="Empty")])
        db.flush()
        db.add(
            Product(
                category_id=2,
                name="Hidden product",
                price=1,
                stock_quantity=1,
                visible_to_ai=False,
            )
        )
        db.commit()
    assert tools.execute_tool(CUSTOMER, "list_categories", {}) == {
        "categories": ["Clothes"]
    }


def test_authenticated_reset_endpoint(shop, monkeypatch):
    from types import SimpleNamespace

    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from db.database import get_db
    from modules.auth.dependencies import get_current_agent
    from integrations.ai_agent.router import router
    from integrations.ai_agent import data_access

    monkeypatch.setattr(data_access, "SessionLocal", shop)
    app = FastAPI()
    app.include_router(router, prefix="/api")

    def db_override():
        with shop() as db:
            yield db

    app.dependency_overrides[get_db] = db_override
    old = add_message(shop, "Old context")
    path = "/api/ai/conversations/1"
    with TestClient(app) as client:
        assert client.post(path + "/reset").status_code == 401
        app.dependency_overrides[get_current_agent] = lambda: SimpleNamespace(
            role="admin", id=1
        )
        response = client.post(path + "/reset")
        assert response.status_code == 200
        assert response.json() == {
            "conversation_id": 1,
            "reset_through_message_id": old,
        }
        assert (
            client.post(path + "/generate", json={"message_id": old}).status_code == 409
        )
        assert client.post("/api/ai/conversations/999/reset").status_code == 404
    with shop() as db:
        assert db.get(Message, old) is not None
