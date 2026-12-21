"""Read-only business data access for the OmniShop AI Agent."""

from sqlalchemy import func
from sqlalchemy.orm import joinedload, selectinload

from db.database import SessionLocal


from modules.products.models import Product, Category
from modules.products.schemas import ProductOut
from modules.products.router import LOW_STOCK_THRESHOLD

from modules.orders.models import Order, OrderItem
from modules.orders.schemas import OrderOut

from modules.customers.service import get_customer_or_404
from modules.conversations.models import Conversation, Message
from modules.conversations.schemas import MessageOut
from .session_reset import reset_boundary


def fetch_categories() -> list[str]:
    """Return only categories containing customer-visible products."""
    with SessionLocal() as db:
        return [
            name
            for (name,) in db.query(Category.name)
            .join(Product, Product.category_id == Category.id)
            .filter(Product.visible_to_ai.is_(True))
            .distinct()
            .order_by(Category.name)
            .all()
        ]


def fetch_products(
    query: str,
    max_price: int | None = None,
    in_stock_only: bool = False,
    limit: int = 10,
) -> list[dict]:
    """Fetch current products that are visible to the AI."""

    if not isinstance(query, str) or not query.strip():
        raise ValueError("A search query is required.")

    query = query.strip()[:200]
    limit = max(1, min(limit, 20))

    with SessionLocal() as db:
        statement = (
            db.query(Product)
            .options(joinedload(Product.category))
            .join(Product.category)
            .filter(Product.visible_to_ai.is_(True))
            .filter(
                Product.name.icontains(query, autoescape=True)
                | Category.name.icontains(query, autoescape=True)
            )
        )

        if max_price is not None:
            statement = statement.filter(Product.price <= max_price)

        if in_stock_only:
            statement = statement.filter(Product.stock_quantity > 0)

        products = statement.order_by(Product.name, Product.id).limit(limit).all()

        return [
            ProductOut.from_product(product, LOW_STOCK_THRESHOLD).model_dump(
                mode="json",
                include={
                    "id",
                    "name",
                    "description",
                    "price",
                    "stock_quantity",
                    "category",
                    "status",
                },
            )
            for product in products
        ]


def fetch_product(product_id: int) -> dict | None:
    """Fetch a single visible product."""

    with SessionLocal() as db:
        product = (
            db.query(Product)
            .options(joinedload(Product.category))
            .filter(
                Product.id == product_id,
                Product.visible_to_ai.is_(True),
            )
            .one_or_none()
        )

        if product is None:
            return None

        return ProductOut.from_product(product, LOW_STOCK_THRESHOLD).model_dump(
            mode="json",
            include={
                "id",
                "name",
                "description",
                "price",
                "stock_quantity",
                "category",
                "status",
            },
        )


def _order_summary(order: Order) -> dict:
    """Serialize an order without exposing shipping details."""

    validated = OrderOut.model_validate(order)

    return validated.model_dump(
        mode="json",
        include={
            "id": True,
            "status": True,
            "payment_status": True,
            "expected_delivery": True,
            "delivery_fee": True,
            "total_amount": True,
            "created_at": True,
            "order_items": {
                "__all__": {
                    "name",
                    "price",
                    "quantity",
                }
            },
        },
    )


def fetch_order_summary(
    order_id: int,
    customer_id: int,
) -> dict | None:
    """Retrieve an order belonging to the authorized customer."""

    if type(customer_id) is not int or customer_id <= 0:
        raise ValueError("A valid customer identity is required.")

    with SessionLocal() as db:
        order = (
            db.query(Order)
            .options(
                joinedload(Order.customer),
                selectinload(Order.order_items),
            )
            .filter(
                Order.id == order_id,
                Order.customer_id == customer_id,
            )
            .one_or_none()
        )

        return _order_summary(order) if order else None


def fetch_order_status(
    order_id: int,
    customer_id: int,
) -> dict | None:
    """Retrieve verified order and delivery status."""

    summary = fetch_order_summary(order_id, customer_id)

    if summary is None:
        return None

    return {
        "id": summary["id"],
        "status": summary["status"],
        "payment_status": summary["payment_status"],
        "expected_delivery": summary["expected_delivery"],
    }


def fetch_customer_orders(
    customer_id: int,
    limit: int = 10,
) -> list[dict]:
    """Fetch recent orders for one authorized customer."""

    if type(customer_id) is not int or customer_id <= 0:
        raise ValueError("A valid customer identity is required.")

    limit = max(1, min(limit, 20))

    with SessionLocal() as db:
        orders = (
            db.query(Order)
            .options(
                joinedload(Order.customer),
                selectinload(Order.order_items),
            )
            .filter(Order.customer_id == customer_id)
            .order_by(
                Order.created_at.desc(),
                Order.id.desc(),
            )
            .limit(limit)
            .all()
        )

        return [_order_summary(order) for order in orders]


def fetch_customer_summary(customer_id: int) -> dict:
    """Reuse the existing backend customer summary service."""

    with SessionLocal() as db:
        customer = get_customer_or_404(db, customer_id)

        return customer.model_dump(
            mode="json",
            include={
                "id",
                "name",
                "orders_count",
                "open_orders_count",
                "total_spent",
            },
        )


def fetch_sales_summary() -> dict:
    """Calculate sales from delivered and paid orders."""

    with SessionLocal() as db:
        paid_orders = (
            db.query(
                func.count(Order.id),
                func.coalesce(func.sum(Order.total_amount), 0),
            )
            .filter(
                Order.status == "delivered",
                Order.payment_status == "paid",
            )
            .one()
        )

        product_sales = (
            db.query(
                OrderItem.product_id,
                OrderItem.name,
                func.sum(OrderItem.quantity).label("units"),
                func.sum(OrderItem.quantity * OrderItem.price).label("revenue"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .filter(
                Order.status == "delivered",
                Order.payment_status == "paid",
            )
            .group_by(
                OrderItem.product_id,
                OrderItem.name,
            )
            .order_by(
                func.sum(OrderItem.quantity).desc(),
                OrderItem.name,
            )
            .all()
        )

        items = [
            {
                "product_id": row.product_id,
                "product_name": row.name,
                "units_sold": int(row.units),
                "product_revenue": int(row.revenue),
            }
            for row in product_sales
        ]

        return {
            "paid_orders": int(paid_orders[0]),
            "total_collected": int(paid_orders[1]),
            "total_product_revenue": sum(item["product_revenue"] for item in items),
            "total_units_sold": sum(item["units_sold"] for item in items),
            "best_selling_products": [
                item for item in items if item["units_sold"] == items[0]["units_sold"]
            ]
            if items
            else [],
            "least_selling_products": [
                item for item in items if item["units_sold"] == items[-1]["units_sold"]
            ]
            if items
            else [],
        }


def fetch_conversation_history(
    conversation_id: int,
    customer_id: int,
    before_message_id: int | None = None,
    limit: int = 10,
) -> list[dict]:
    """Fetch recent messages from an authorized conversation."""

    limit = max(1, min(limit, 20))

    with SessionLocal() as db:
        conversation = (
            db.query(Conversation)
            .filter(
                Conversation.id == conversation_id,
                Conversation.customer_id == customer_id,
            )
            .one_or_none()
        )

        if conversation is None:
            raise PermissionError("Conversation not available.")

        statement = db.query(Message).filter(
            Message.conversation_id == conversation_id,
            Message.id > reset_boundary(db, conversation_id),
        )

        if before_message_id is not None:
            statement = statement.filter(Message.id < before_message_id)

        messages = statement.order_by(Message.id.desc()).limit(limit).all()

        history = []

        for message in reversed(messages):
            validated = MessageOut.model_validate(message)

            history.append(
                {
                    "role": ("user" if validated.sender == "customer" else "assistant"),
                    "content": validated.text[:2000],
                }
            )

        return history


def fetch_conversation_state(
    conversation_id: int,
    customer_id: int,
) -> dict | None:
    """Read the current AI mode and conversation status."""

    with SessionLocal() as db:
        conversation = (
            db.query(Conversation)
            .filter(
                Conversation.id == conversation_id,
                Conversation.customer_id == customer_id,
            )
            .one_or_none()
        )

        if conversation is None:
            return None

        return {
            "id": conversation.id,
            "customer_id": conversation.customer_id,
            "status": conversation.status,
            "ai_mode": conversation.ai_mode,
            "ai_paused": conversation.ai_paused,
            "reset_through_message_id": reset_boundary(db, conversation_id),
        }
