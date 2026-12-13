from datetime import UTC, datetime

from db.database import Base
from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("delivery_fee >= 0", name="ck_orders_delivery_fee_not_negative"),
        CheckConstraint("total_amount >= 0", name="ck_orders_total_amount_not_negative"),
    )

    id = Column(Integer, primary_key=True)
    # Customers only come from the channels and are never deleted, so RESTRICT.
    customer_id = Column(
        Integer, ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    # The allowed values are listed in schemas.py.
    status = Column(String(20), nullable=False, default="pending")
    # Cash on delivery: unpaid until delivered, then paid. A returned order stays unpaid.
    payment_status = Column(String(20), nullable=False, default="unpaid")
    # Who placed it: the AI agent or a human agent.
    source = Column(String(20), nullable=False, default="human")
    # The messaging channel it was placed on (same values as Conversation.platform).
    channel = Column(String(20), nullable=False)

    # Shipping address. The recipient can differ from the customer, e.g. a gift.
    recipient_name = Column(String(100), nullable=False)
    phone = Column(String(30), nullable=False)
    city = Column(String(100), nullable=False)
    address_details = Column(String(500), nullable=False)
    expected_delivery = Column(Date, nullable=True)

    # Copied when the order is placed, so changing the fee later doesn't change old orders.
    delivery_fee = Column(Integer, nullable=False, default=0)
    # Line items + delivery fee, kept in step by the service.
    total_amount = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    customer = relationship("Customer")
    order_items = relationship(
        "OrderItem",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderItem.id",
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_items_quantity_positive"),
        CheckConstraint("price >= 0", name="ck_order_items_price_not_negative"),
    )

    id = Column(Integer, primary_key=True)
    order_id = Column(
        Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # SET NULL: deleting a product keeps past receipts (they have their own copy of
    # the name, image and price below).
    product_id = Column(
        Integer, ForeignKey("products.id", ondelete="SET NULL"), nullable=True, index=True
    )
    # Copied from the product when the order is placed, so later edits don't change receipts.
    name = Column(String(200), nullable=False)
    image_url = Column(String(500), nullable=True)
    price = Column(Integer, nullable=False)  # unit price at the time of the order
    quantity = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    order = relationship("Order", back_populates="order_items")
    product = relationship("Product")
