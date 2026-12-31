"""Customer checkout: quote first, then commit a verified confirmation."""

import re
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
from .session_reset import reset_boundary
from .shop_policy import amount, delivery_date
from .localization import language, normalize_arabic, tr

CONFIRM_TEXT = "CONFIRM ORDER"
QUOTE_TTL = timedelta(minutes=15)


def is_confirmation(message: str) -> bool:
    """Only explicit affirmative phrases; never accept a substring or negation."""
    if normalize_arabic(message).strip().strip(".!").strip() in {"اكد الطلب", "تاكيد الطلب", "اؤكد الطلب"}:
        return True
    return (
        re.fullmatch(r"\s*\**\s*confirm(?:\s+order)?\s*\**\s*[.!]?\s*", message, re.I)
        is not None
    )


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
        or getattr(conversation, "is_comment", False)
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
    if (
        latest is None
        or latest.id != message_id
        or latest.sender != "customer"
        or message_id <= reset_boundary(db, conversation_id)
    ):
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


def _receipt(order, lang="en"):
    if lang == "ar":
        statuses = {"pending": "قيد الانتظار", "confirmed": "مؤكد", "processing": "قيد المعالجة",
                    "shipped": "تم الشحن", "delivered": "تم التسليم", "cancelled": "ملغى"}
        return (
            f"تم إنشاء طلبك رقم #{order.id} بنجاح. الإجمالي: {amount(order.total_amount)}. "
            f"الحالة: {statuses.get(order.status, order.status)}. الدفع نقدًا عند الاستلام. "
            f"التوصيل المتوقع: {order.expected_delivery or 'سيؤكد المتجر الموعد'}."
        )
    return (
        f"Your order #{order.id} has been placed successfully. "
        f"Total: {amount(order.total_amount)}. Status: {order.status}. "
        f"Payment: cash on delivery. Expected delivery: {order.expected_delivery or 'the shop will confirm the date'}."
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
        conversation, latest = _lock_current(
            db, context.customer_id, context.conversation_id, context.message_id
        )
        lang = language(latest.text)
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
                "message": tr(lang, "One or more requested items are unavailable in the requested quantity.", "بعض المنتجات غير متوفرة بالكمية المطلوبة."),
            }

        prices = {str(p.id): p.price for p in products.values()}
        lines = [
            f"- {products[item.product_id].name} × {item.quantity}: "
            f"{amount(products[item.product_id].price * item.quantity)}"
            for item in order_in.items
        ]
        total = sum(
            products[item.product_id].price * item.quantity for item in order_in.items
        )
        fee = orders.DEFAULT_DELIVERY_FEE
        quote = "\n".join(
            [
                tr(lang, "Please review your order:", "يرجى مراجعة طلبك:"),
                *lines,
                tr(lang, f"Delivery fee: {amount(fee)}", f"رسوم التوصيل: {amount(fee)}"),
                tr(lang, f"Total: {amount(total + fee)}", f"الإجمالي: {amount(total + fee)}"),
                tr(lang, "Payment: cash on delivery.", "الدفع نقدًا عند الاستلام."),
                tr(lang, f"Recipient: {order_in.recipient_name}", f"اسم المستلم: {order_in.recipient_name}"),
                tr(lang, f"Phone: {order_in.phone}", f"الهاتف: {order_in.phone}"),
                tr(lang, f"Delivery address: {order_in.city}, {order_in.address_details}", f"العنوان: {order_in.city}, {order_in.address_details}"),
                tr(lang, "Reply CONFIRM ORDER within 15 minutes to place this order.", "اكتب أكد الطلب خلال 15 دقيقة لإتمام الطلب."),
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
        lang = language(latest.text)
        if not is_confirmation(latest.text):
            raise PermissionError("Order confirmation required.")
        draft = db.execute(
            select(OrderDraft)
            .where(
                OrderDraft.conversation_id == conversation_id,
                OrderDraft.message_id < message_id,
                OrderDraft.message_id > reset_boundary(db, conversation_id),
            )
            .order_by(OrderDraft.message_id.desc())
            .limit(1)
            .with_for_update()
        ).scalar_one_or_none()
        if draft is None:
            return tr(lang, "There is no order awaiting confirmation. Please tell me what you would like to order.", "لا يوجد طلب بانتظار التأكيد. احكيلي شو بدك تطلب.")
        if draft.order_id is not None:
            return _receipt(orders.get_order_or_404(db, draft.order_id), lang)
        expires = draft.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        if expires <= datetime.now(UTC):
            return tr(lang, "Your order quote has expired. Please request a new quote.", "انتهت صلاحية عرض الطلب. اطلب عرضًا جديدًا.")
        previous = db.execute(
            select(Message)
            .where(Message.conversation_id == conversation_id, Message.id < message_id)
            .order_by(Message.id.desc())
            .limit(1)
        ).scalar_one_or_none()
        reoffer = False
        if (
            previous is None
            or previous.sender != "agent"
            or previous.id <= draft.message_id
            or previous.text.strip() != draft.quote.strip()
        ):
            # An intervening message must not authorize purchase. Re-present only
            # a previously sent, unchanged quote. Never extend its original expiry.
            was_sent = db.scalar(
                select(Message.id)
                .where(
                    Message.conversation_id == conversation_id,
                    Message.id > draft.message_id,
                    Message.id < message_id,
                    Message.sender == "agent",
                    Message.text == draft.quote,
                )
                .limit(1)
            )
            if was_sent is None:
                return tr(lang, "Please request and review a new order quote before confirming.", "يرجى طلب ومراجعة عرض جديد قبل التأكيد.")
            reoffer = True

        order_in = OrderCreate.model_validate(draft.payload["order"])
        if (
            order_in.customer_id != customer_id
            or order_in.channel != conversation.platform
        ):
            raise PermissionError("Order identity mismatch.")
        products = _products(db, order_in.items, lock=True)
        if products is None:
            return tr(lang, "One or more requested items are no longer available in the requested quantity. No order was placed.", "بعض المنتجات لم تعد متوفرة بالكمية المطلوبة. لم يتم إنشاء طلب.")
        if (
            any(
                p.price != draft.payload["prices"][str(p.id)] for p in products.values()
            )
            or draft.payload["fee"] != orders.DEFAULT_DELIVERY_FEE
        ):
            return tr(lang, "The price or delivery fee has changed. Please request a new quote. No order was placed.", "تغير السعر أو رسوم التوصيل. اطلب عرضًا جديدًا. لم يتم إنشاء طلب.")
        if reoffer:
            return draft.quote
        try:
            order_in = order_in.model_copy(
                update={"expected_delivery": delivery_date()}
            )
            order = orders.create_order(db, order_in, commit=False)
            draft.order_id = order.id
            draft.confirmation_message_id = message_id
            receipt = _receipt(order, lang)
            db.commit()
        except HTTPException as error:
            db.rollback()
            if error.status_code in {404, 409}:
                return tr(lang, "The requested order is no longer available. No order was placed.", "الطلب غير متاح الآن. لم يتم إنشاء طلب.")
            raise
        return receipt
