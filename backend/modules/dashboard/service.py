"""Dashboard figures, all worked out in SQL from the live tables, so nothing can go stale.

- Sales count paid orders. With cash on delivery that means delivered ones.
- The daily chart and top products go by the day an order was *placed* and leave out
  cancelled and returned orders: there's no stored payment date to go by.
- The Test Customer's orders and messages are never counted.
"""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from modules.conversations.models import Conversation, Message
from modules.dashboard.schemas import (
    Attention,
    DailyOrders,
    DashboardOut,
    DashboardStats,
    Period,
    TopProduct,
)
from modules.orders.models import Order, OrderItem
from modules.orders.service import OPEN_STATUSES, RESTOCK_STATUSES
from modules.products.models import Product
from modules.products.router import LOW_STOCK_THRESHOLD

TOP_PRODUCTS_LIMIT = 5
TEST_PLATFORM = "test"


def make_period(days: int, timezone: str, now: datetime | None = None) -> Period:
    tz = ZoneInfo(timezone)
    today = (now or datetime.now(UTC)).astimezone(tz).date()
    first_day = today - timedelta(days=days - 1)
    return Period(
        timezone=timezone,
        today=today,
        first_day=first_day,
        starts_at=datetime.combine(first_day, time.min, tzinfo=tz),
        today_starts_at=datetime.combine(today, time.min, tzinfo=tz),
    )


def get_dashboard(db: Session, period: Period) -> DashboardOut:
    orders = _order_totals(db, period)
    products = _product_totals(db)
    return DashboardOut(
        stats=DashboardStats(
            total_sales=orders.total_sales,
            open_orders=orders.open_orders,
            inventory_value=products.inventory_value,
            items_in_inventory=products.items_in_inventory,
            total_products=products.total_products,
            customers_today=_customers_today(db, period),
        ),
        attention=Attention(
            pending_orders=orders.pending_orders,
            overdue_orders=orders.overdue_orders,
            low_stock_products=products.low_stock,
            out_of_stock_products=products.out_of_stock,
        ),
        daily_orders=_daily_orders(db, period),
        top_products=_top_products(db, period),
    )


def _order_totals(db: Session, period: Period):
    is_open = Order.status.in_(OPEN_STATUSES)
    return db.execute(
        select(
            func.coalesce(
                func.sum(Order.total_amount).filter(Order.payment_status == "paid"), 0
            ).label("total_sales"),
            func.count().filter(is_open).label("open_orders"),
            func.count().filter(Order.status == "pending").label("pending_orders"),
            func.count()
            .filter(is_open, Order.expected_delivery < period.today)
            .label("overdue_orders"),
        ).where(Order.channel != TEST_PLATFORM)
    ).one()


def _product_totals(db: Session):
    stock = Product.stock_quantity
    return db.execute(
        select(
            func.count(Product.id).label("total_products"),
            func.coalesce(func.sum(stock), 0).label("items_in_inventory"),
            func.coalesce(func.sum(stock * Product.price), 0).label("inventory_value"),
            # Same limits as Product.stock_status.
            func.count().filter(stock <= 0).label("out_of_stock"),
            func.count().filter(stock > 0, stock <= LOW_STOCK_THRESHOLD).label("low_stock"),
        )
    ).one()


def _customers_today(db: Session, period: Period) -> int:
    return db.execute(
        select(func.count(Conversation.customer_id.distinct()))
        .join(Message, Message.conversation_id == Conversation.id)
        .where(
            Message.sender == "customer",
            Message.created_at >= period.today_starts_at,
            Conversation.platform != TEST_PLATFORM,
        )
    ).scalar_one()


def _placed_in(period: Period):
    """Conditions for orders placed in the period that weren't cancelled or returned."""
    return (
        Order.created_at >= period.starts_at,
        Order.status.not_in(RESTOCK_STATUSES),
        Order.channel != TEST_PLATFORM,
    )


def _daily_orders(db: Session, period: Period) -> list[DailyOrders]:
    # The calendar day where the viewer is, not the UTC day.
    day = func.date(func.timezone(period.timezone, Order.created_at)).label("day")
    rows = db.execute(
        select(day, func.count().label("orders"), func.sum(Order.total_amount).label("amount"))
        .where(*_placed_in(period))
        .group_by("day")
    )
    by_day = {row.day: row for row in rows}

    result = []
    for offset in range((period.today - period.first_day).days + 1):
        current = period.first_day + timedelta(days=offset)
        row = by_day.get(current)
        result.append(
            DailyOrders(
                day=current,
                orders=row.orders if row else 0,
                amount=row.amount if row else 0,
            )
        )
    return result


def _top_products(db: Session, period: Period) -> list[TopProduct]:
    """Best sellers by units, under their current name. Deleted products are left out."""
    units_sold = func.sum(OrderItem.quantity).label("units_sold")
    amount = func.sum(OrderItem.quantity * OrderItem.price).label("amount")
    rows = db.execute(
        select(Product.id, Product.name, Product.image_url, units_sold, amount)
        .join(OrderItem, OrderItem.product_id == Product.id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(*_placed_in(period))
        .group_by(Product.id)
        .order_by(units_sold.desc(), amount.desc(), Product.id)
        .limit(TOP_PRODUCTS_LIMIT)
    )
    return [TopProduct.model_validate(row, from_attributes=True) for row in rows]
