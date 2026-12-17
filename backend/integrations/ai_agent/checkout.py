"""Customer checkout: quote first, then commit a verified confirmation."""

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, Text, select
from sqlalchemy.orm import Session

from db.database import Base, SessionLocal
from modules.conversations.models import Conversation, Message
from modules.orders import service as orders
from modules.orders.schemas import OrderCreate
from modules.products.models import Product

CONFIRM_TEXT = "CONFIRM ORDER"
QUOTE_TTL = timedelta(minutes=15)


class OrderDraft(Base):
    """One immutable quote per source message; consumed once in the order transaction."""

    __tablename__ = "ai_order_drafts"

    message_id = Column(
        Integer, ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True
    )
    conversation_id = Column(
        Integer,
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    payload = Column(JSON, nullable=False)
    quote = Column(Text, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    confirmation_message_id = Column(Integer, unique=True, nullable=True)
    order_id = Column(Integer, ForeignKey("orders.id"), unique=True, nullable=True)


@dataclass
class CheckoutContext:
    customer_id: int
    conversation_id: int
    message_id: int
    quote_reply: str | None = None


_current_checkout: ContextVar[CheckoutContext | None] = ContextVar(
    "omnishop_checkout", default=None
)


@contextmanager
def checkout_scope(customer_id: int, conversation_id: int, message_id: int):
    context = CheckoutContext(customer_id, conversation_id, message_id)
    token = _current_checkout.set(context)
    try:
        yield context
    finally:
        _current_checkout.reset(token)


def _lock_current(db: Session, customer_id: int, conversation_id: int, message_id: int):
    conversation = db.execute(
        select(Conversation)
        .where(
            Conversation.id == conversation_id, Conversation.customer_id == customer_id
        )
        .with_for_update()
    ).scalar_one_or_none()
    if (
        conversation is None
        or conversation.status == "closed"
        or conversation.ai_paused
    ):
        raise PermissionError("Conversation not available.")
    latest = db.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.id.desc())
        .limit(1)
    ).scalar_one_or_none()
    if latest is None or latest.id != message_id or latest.sender != "customer":
        raise PermissionError("Customer message is no longer current.")
    return conversation, latest


def _products(db, items, *, lock=False):
    query = (
        select(Product)
        .where(
            Product.id.in_([item.product_id for item in items]),
            Product.visible_to_ai.is_(True),
        )
        .order_by(Product.id)
    )
    if lock:
        query = query.with_for_update()
    products = {p.id: p for p in db.execute(query).scalars()}
    for item in items:
        product = products.get(item.product_id)
        if product is None or product.stock_quantity < item.quantity:
            return None
    return products


def _receipt(order):
    return (
        f"Your order #{order.id} has been placed successfully. "
        f"Total: {order.total_amount}. Status: {order.status}."
    )


def prepare_order(actor, args: dict) -> dict:
    """Build a quote; the model cannot create an order or set the customer identity."""
    context = _current_checkout.get()
    if (
        actor.role != "customer"
        or context is None
        or context.customer_id != actor.customer_id
    ):
        raise PermissionError("Authenticated customer conversation required.")

    with SessionLocal() as db:
        conversation, _ = _lock_current(
            db, context.customer_id, context.conversation_id, context.message_id
        )
        existing = db.get(OrderDraft, context.message_id)
        if existing is not None:
            context.quote_reply = existing.quote
            return {"prepared": True, "quote": existing.quote}

        order_in = OrderCreate(
            **args,
            customer_id=context.customer_id,
            channel=conversation.platform,
            source="ai",
        )
        products = _products(db, order_in.items)
        if products is None:
            return {
                "prepared": False,
                "message": "One or more requested items are unavailable in the requested quantity.",
            }

        prices = {str(p.id): p.price for p in products.values()}
        lines = [
            f"- {products[item.product_id].name} × {item.quantity}: "
            f"{products[item.product_id].price * item.quantity}"
            for item in order_in.items
        ]
        total = sum(
            products[item.product_id].price * item.quantity for item in order_in.items
        )
        fee = orders.DEFAULT_DELIVERY_FEE
        quote = "\n".join(
            [
                "Please review your order:",
                *lines,
                f"Delivery fee: {fee}",
                f"Total: {total + fee}",
                f"Recipient: {order_in.recipient_name}",
                f"Phone: {order_in.phone}",
                f"Delivery address: {order_in.city}, {order_in.address_details}",
                "Reply CONFIRM ORDER within 15 minutes to place this order.",
            ]
        )
        db.add(
            OrderDraft(
                message_id=context.message_id,
                conversation_id=context.conversation_id,
                payload={
                    "order": order_in.model_dump(mode="json"),
                    "prices": prices,
                    "fee": fee,
                },
                quote=quote,
                expires_at=datetime.now(UTC) + QUOTE_TTL,
            )
        )
        db.commit()
        context.quote_reply = quote
        return {"prepared": True, "quote": quote}


def confirm_order(customer_id: int, conversation_id: int, message_id: int) -> str:
    """Commit only a stored explicit customer confirmation, once, using the order service."""

    with SessionLocal() as db:
        conversation, latest = _lock_current(
            db, customer_id, conversation_id, message_id
        )
        if latest.text.strip().upper() != CONFIRM_TEXT:
            raise PermissionError("Order confirmation required.")
        draft = db.execute(
            select(OrderDraft)
            .where(
                OrderDraft.conversation_id == conversation_id,
                OrderDraft.message_id < message_id,
            )
            .order_by(OrderDraft.message_id.desc())
            .limit(1)
            .with_for_update()
        ).scalar_one_or_none()
        if draft is None:
            return "There is no order awaiting confirmation. Please tell me what you would like to order."
        if draft.order_id is not None:
            return _receipt(orders.get_order_or_404(db, draft.order_id))
        expires = draft.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        if expires <= datetime.now(UTC):
            return "Your order quote has expired. Please request a new quote."
        previous = db.execute(
            select(Message)
            .where(Message.conversation_id == conversation_id, Message.id < message_id)
            .order_by(Message.id.desc())
            .limit(1)
        ).scalar_one_or_none()
        if (
            previous is None
            or previous.sender != "agent"
            or previous.id <= draft.message_id
            or previous.text.strip() != draft.quote.strip()
        ):
            return "Please request and review a new order quote before confirming."

        order_in = OrderCreate.model_validate(draft.payload["order"])
        if (
            order_in.customer_id != customer_id
            or order_in.channel != conversation.platform
        ):
            raise PermissionError("Order identity mismatch.")
        products = _products(db, order_in.items, lock=True)
        if products is None:
            return "One or more requested items are no longer available in the requested quantity. No order was placed."
        if (
            any(
                p.price != draft.payload["prices"][str(p.id)] for p in products.values()
            )
            or draft.payload["fee"] != orders.DEFAULT_DELIVERY_FEE
        ):
            return "The price or delivery fee has changed. Please request a new quote. No order was placed."
        try:
            order = orders.create_order(db, order_in, commit=False)
            draft.order_id = order.id
            draft.confirmation_message_id = message_id
            receipt = _receipt(order)
            db.commit()
        except HTTPException as error:
            db.rollback()
            if error.status_code in {404, 409}:
                return (
                    "The requested order is no longer available. No order was placed."
                )
            raise
        return receipt
