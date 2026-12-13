from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from modules.conversations.schemas import CustomerSummary, Platform
from modules.products.schemas import ORMModel, UTCDateTime

# Same values as the frontend's OrderStatus.
# "cancelled": stopped before it shipped. "returned": shipped, but the customer refused it.
OrderStatus = Literal["pending", "processing", "shipped", "delivered", "cancelled", "returned"]
# Cash on delivery: set by the server from the status, never sent by the frontend.
PaymentStatus = Literal["paid", "unpaid", "refunded"]
OrderSource = Literal["ai", "human"]

# Spaces around the text are dropped, so "  " counts as empty.
Text100 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=30)]
Details = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


# ---------- Order items ----------


class OrderItemCreate(BaseModel):
    """One line of a new order. The price isn't sent: the server copies it from the product."""

    product_id: int
    quantity: int = Field(default=1, gt=0)


class OrderItemOut(ORMModel):
    id: int
    product_id: int | None  # null once the product has been deleted
    name: str
    image_url: str | None
    price: int  # unit price at the time of the order
    quantity: int


# ---------- Orders ----------


class ShippingAddress(BaseModel):
    recipient_name: Text100
    phone: Phone
    city: Text100
    address_details: Details


class OrderCreate(ShippingAddress):
    """Body of POST /api/orders. Prices, totals, status and payment are worked out by the server."""

    customer_id: int
    channel: Platform
    source: OrderSource = "human"
    expected_delivery: date | None = None
    items: list[OrderItemCreate] = Field(min_length=1)

    @field_validator("items")
    @classmethod
    def no_duplicate_products(cls, items: list[OrderItemCreate]) -> list[OrderItemCreate]:
        """Each product appears once; raise the quantity instead of repeating it."""
        ids = [item.product_id for item in items]
        if len(ids) != len(set(ids)):
            raise ValueError("Each product can only appear once in an order")
        return items


class OrderUpdate(BaseModel):
    """Changes from the order side panel. Leave a field out to keep it.

    The line items can't be changed: cancel the order and place a new one.
    """

    status: OrderStatus | None = None
    expected_delivery: date | None = None  # null clears it
    recipient_name: Text100 | None = None
    phone: Phone | None = None
    city: Text100 | None = None
    address_details: Details | None = None

    @model_validator(mode="after")
    def required_fields_not_null(self) -> "OrderUpdate":
        """Leaving a field out keeps it; only expected_delivery can be cleared with null."""
        required = ("status", "recipient_name", "phone", "city", "address_details")
        cleared = [f for f in required if f in self.model_fields_set and getattr(self, f) is None]
        if cleared:
            raise ValueError(f"These fields can't be empty: {', '.join(cleared)}")
        return self


class OrderOut(ORMModel):
    """One order with its lines."""

    id: int
    customer: CustomerSummary
    status: OrderStatus
    payment_status: PaymentStatus
    source: OrderSource
    channel: Platform
    recipient_name: str
    phone: str
    city: str
    address_details: str
    expected_delivery: date | None
    delivery_fee: int
    total_amount: int
    order_items: list[OrderItemOut]
    created_at: UTCDateTime
    updated_at: UTCDateTime
