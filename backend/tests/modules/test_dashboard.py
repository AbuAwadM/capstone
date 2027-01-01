"""GET /api/dashboard: what each figure counts, and where a day starts."""

from datetime import UTC, date, datetime, timedelta

import pytest
from modules.conversations.models import Conversation, Message
from modules.customers.models import Customer
from modules.dashboard import service
from modules.orders.models import Order, OrderItem
from modules.products.models import Category, Product

# 22:30 UTC on 9 March is already 10 March in Amman (UTC+3).
NOW = datetime(2026, 3, 9, 22, 30, tzinfo=UTC)
AMMAN = "Asia/Amman"


@pytest.fixture
def customer(db):
    customer = Customer(name="Lina")
    db.add(customer)
    db.commit()
    return customer


@pytest.fixture
def make_product(db):
    category = Category(name="Clothes")

    def make(name="Hoodie", price=10, stock=100) -> Product:
        product = Product(name=name, price=price, stock_quantity=stock, category=category)
        db.add(product)
        db.commit()
        return product

    return make


@pytest.fixture
def make_order(db, customer):
    def make(status="pending", total=50, placed=NOW, channel="facebook", items=(), **fields):
        order = Order(
            customer_id=customer.id,
            status=status,
            payment_status="paid" if status == "delivered" else "unpaid",
            channel=channel,
            recipient_name="Lina",
            phone="0790000000",
            city="Amman",
            address_details="Street 1",
            total_amount=total,
            created_at=placed,
            order_items=[
                OrderItem(product_id=p.id, name=p.name, price=p.price, quantity=quantity)
                for p, quantity in items
            ],
            **fields,
        )
        db.add(order)
        db.commit()
        return order

    return make


@pytest.fixture
def add_message(db):
    def add(customer, sender="customer", at=NOW, platform="facebook"):
        conversation = Conversation(customer=customer, title="Chat", platform=platform)
        conversation.messages.append(Message(sender=sender, text="Hi", created_at=at))
        db.add(conversation)
        db.commit()

    return add


def dashboard(db, days=7, timezone=AMMAN):
    return service.get_dashboard(db, service.make_period(days, timezone, NOW))


def test_empty_shop_is_all_zeros(admin_client):
    response = admin_client.get("/api/dashboard", params={"days": 7, "timezone": AMMAN})

    assert response.status_code == 200
    body = response.json()
    assert set(body["stats"].values()) == {0}
    assert set(body["attention"].values()) == {0}
    assert len(body["daily_orders"]) == 7
    assert body["top_products"] == []


@pytest.mark.parametrize(
    "params", [{"days": 0}, {"days": 91}, {"timezone": "Mars/Base"}, {"timezone": "../etc/passwd"}]
)
def test_bad_parameters_are_refused(admin_client, params):
    assert admin_client.get("/api/dashboard", params=params).status_code == 422


def test_only_paid_orders_are_sales(db, make_order):
    make_order("delivered", total=70)
    make_order("delivered", total=30, placed=NOW - timedelta(days=400))  # all time
    for status in ("pending", "processing", "shipped", "cancelled", "returned"):
        make_order(status, total=1000)

    stats = dashboard(db).stats

    assert stats.total_sales == 100
    assert stats.open_orders == 3


def test_overdue_means_open_and_before_today(db, make_order):
    make_order("shipped", expected_delivery=date(2026, 3, 9))  # yesterday in Amman
    make_order("pending", expected_delivery=date(2026, 3, 10))  # today
    make_order("delivered", expected_delivery=date(2026, 3, 1))
    make_order("pending")

    attention = dashboard(db).attention

    assert attention.overdue_orders == 1
    assert attention.pending_orders == 2
    assert dashboard(db, timezone="UTC").attention.overdue_orders == 0


def test_inventory(db, make_product):
    make_product("Plenty", price=10, stock=26)
    make_product("Low", price=5, stock=25)
    make_product("Gone", price=99, stock=0)

    result = dashboard(db)

    assert result.stats.total_products == 3
    assert result.stats.items_in_inventory == 51
    assert result.stats.inventory_value == 385
    assert result.attention.low_stock_products == 1
    assert result.attention.out_of_stock_products == 1


def test_customers_today_counts_each_writer_once(db, customer, add_message):
    other = Customer(name="Omar")
    add_message(customer)
    add_message(customer, platform="instagram")
    add_message(other, sender="agent")  # we wrote to them
    add_message(other, at=NOW - timedelta(hours=2))  # 23:30 yesterday in Amman

    assert dashboard(db).stats.customers_today == 1
    assert dashboard(db, timezone="UTC").stats.customers_today == 2


def test_daily_orders_use_the_viewers_days(db, make_order):
    make_order(total=20)
    make_order("delivered", total=30)
    make_order("cancelled", total=1000)
    make_order("returned", total=1000)
    make_order(total=5, placed=datetime(2026, 3, 3, 21, 0, tzinfo=UTC))  # 4 March, 00:00
    make_order(total=7, placed=datetime(2026, 3, 3, 20, 59, tzinfo=UTC))  # 3 March: too old

    days = dashboard(db).daily_orders

    assert [d.day for d in days] == [date(2026, 3, n) for n in range(4, 11)]
    assert (days[0].orders, days[0].amount) == (1, 5)
    assert (days[-1].orders, days[-1].amount) == (2, 50)
    assert all(d.orders == 0 and d.amount == 0 for d in days[1:-1])


def test_top_products(db, make_order, make_product):
    products = [make_product(f"P{n}", price=10) for n in range(6)]
    for n, product in enumerate(products):
        make_order(items=[(product, n + 1)])
    make_order("cancelled", items=[(products[0], 50)])
    make_order(items=[(products[0], 50)], placed=NOW - timedelta(days=8))

    top = dashboard(db).top_products

    assert [(p.name, p.units_sold, p.amount) for p in top] == [
        ("P5", 6, 60),
        ("P4", 5, 50),
        ("P3", 4, 40),
        ("P2", 3, 30),
        ("P1", 2, 20),
    ]


def test_the_test_customer_is_not_counted(db, customer, make_order, make_product, add_message):
    make_order("delivered", channel="test", items=[(make_product(), 1)])
    make_order("pending", channel="test", expected_delivery=date(2026, 1, 1))
    add_message(customer, platform="test")

    result = dashboard(db)

    assert result.stats.total_sales == 0
    assert result.stats.open_orders == 0
    assert result.stats.customers_today == 0
    assert result.attention.pending_orders == 0
    assert result.attention.overdue_orders == 0
    assert sum(d.orders for d in result.daily_orders) == 0
    assert result.top_products == []
