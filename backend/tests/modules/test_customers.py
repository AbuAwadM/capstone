from datetime import UTC, datetime, timedelta

import pytest
from modules.conversations.models import Conversation
from modules.customers.models import Customer, CustomerIdentity
from modules.customers.service import get_or_create_from_channel
from modules.orders.models import Order

URL = "/api/customers"
NOW = datetime.now(UTC)


@pytest.fixture(autouse=True)
def logged_in(admin_client):
    """Every test here calls the API as an admin; who may call it is tested in test_access.py."""


@pytest.fixture
def make_customer(db):
    def make(name="Sara Khalil", platforms=("whatsapp",)) -> Customer:
        customer = Customer(name=name)
        for platform in platforms:
            customer.identities.append(
                CustomerIdentity(platform=platform, platform_user_id=f"{platform}-{name}")
            )
        db.add(customer)
        db.commit()
        return customer

    return make


def add_order(db, customer, status, total, days_ago=0, city="Amman", phone="+962 79 000 0000"):
    db.add(
        Order(
            customer=customer,
            status=status,
            payment_status="paid" if status == "delivered" else "unpaid",
            channel="whatsapp",
            recipient_name=customer.name,
            phone=phone,
            city=city,
            address_details="Somewhere 1",
            total_amount=total,
            created_at=NOW - timedelta(days=days_ago),
        )
    )
    db.commit()


def add_conversation(db, customer, minutes_ago):
    db.add(
        Conversation(
            customer=customer,
            title="Hello",
            platform="whatsapp",
            last_message_at=NOW - timedelta(minutes=minutes_ago),
        )
    )
    db.commit()


# ---------- Totals ----------


def test_a_customer_with_no_orders_or_chats(client, make_customer):
    customer = make_customer(platforms=("instagram", "whatsapp"))
    body = client.get(f"{URL}/{customer.id}").json()

    assert body["channels"] == ["instagram", "whatsapp"]
    assert body["orders_count"] == 0
    assert body["open_orders_count"] == 0
    assert body["total_spent"] == 0
    assert body["phone"] is None
    assert body["city"] is None
    assert body["last_contact_at"] is None


def test_totals_come_from_orders_and_conversations(client, db, make_customer):
    customer = make_customer()
    add_order(db, customer, "delivered", 40, days_ago=10, city="Irbid")
    add_order(db, customer, "delivered", 25, days_ago=5, city="Irbid")
    add_order(db, customer, "returned", 99, days_ago=4)  # never paid
    add_order(db, customer, "shipped", 30, days_ago=1, city="Zarqa", phone="+962 77 111 2222")
    add_order(db, customer, "pending", 12, days_ago=0, city="Aqaba", phone="+962 78 333 4444")
    add_conversation(db, customer, minutes_ago=90)
    add_conversation(db, customer, minutes_ago=5)

    body = client.get(f"{URL}/{customer.id}").json()

    assert body["orders_count"] == 5
    assert body["open_orders_count"] == 2  # shipped + pending
    assert body["total_spent"] == 65  # paid (delivered) orders only
    # From the latest order.
    assert body["city"] == "Aqaba"
    assert body["phone"] == "+962 78 333 4444"
    last_contact = datetime.fromisoformat(body["last_contact_at"])
    assert abs(last_contact - (NOW - timedelta(minutes=5))) < timedelta(seconds=1)


def test_one_customers_orders_dont_count_for_another(client, db, make_customer):
    sara = make_customer("Sara")
    omar = make_customer("Omar")
    add_order(db, sara, "delivered", 50)

    assert client.get(f"{URL}/{omar.id}").json()["orders_count"] == 0
    assert client.get(f"{URL}/{sara.id}").json()["total_spent"] == 50


def test_unknown_customer(client):
    assert client.get(f"{URL}/999999").status_code == 404


# ---------- List and filters ----------


def test_list_is_most_recently_in_touch_first(client, db, make_customer):
    quiet = make_customer("Quiet")  # never wrote: last
    old = make_customer("Old")
    recent = make_customer("Recent")
    add_conversation(db, old, minutes_ago=600)
    add_conversation(db, recent, minutes_ago=1)

    ids = [row["id"] for row in client.get(URL).json()]
    assert ids == [recent.id, old.id, quiet.id]


def test_filters(client, db, make_customer):
    sara = make_customer("Sara Khalil", platforms=("whatsapp",))
    omar = make_customer("Omar 100%", platforms=("facebook",))
    add_order(db, sara, "pending", 10)

    def names(**params):
        return {row["name"] for row in client.get(URL, params=params).json()}

    assert names(search="khal") == {"Sara Khalil"}
    assert names(search="%") == {"Omar 100%"}  # matched literally, not as a wildcard
    assert names(channel="facebook") == {omar.name}
    assert names(has_orders="true") == {sara.name}
    assert names(has_orders="false") == {omar.name}
    assert client.get(URL, params={"channel": "email"}).status_code == 422


def test_customers_are_read_only(client, make_customer):
    customer = make_customer()
    assert client.post(URL, json={"name": "New"}).status_code == 405
    assert client.delete(f"{URL}/{customer.id}").status_code == 405


def test_conversations_can_be_filtered_by_customer(client, db, make_customer):
    sara = make_customer("Sara")
    omar = make_customer("Omar")
    add_conversation(db, sara, minutes_ago=1)
    add_conversation(db, omar, minutes_ago=2)

    rows = client.get("/api/conversations", params={"customer_id": sara.id}).json()
    assert [row["customer"]["id"] for row in rows] == [sara.id]


# ---------- Created from the channels ----------


def test_get_or_create_from_channel_creates_once(db):
    first = get_or_create_from_channel(db, "telegram", "12345", "Lina")
    db.commit()
    again = get_or_create_from_channel(db, "telegram", "12345", "Lina N.")

    assert again.id == first.id
    assert first.identities[0].platform == "telegram"
    assert db.query(Customer).count() == 1


def test_the_same_id_on_another_platform_is_another_customer(db):
    telegram = get_or_create_from_channel(db, "telegram", "12345", "Lina")
    whatsapp = get_or_create_from_channel(db, "whatsapp", "12345", "Someone else")
    db.commit()
    assert telegram.id != whatsapp.id
