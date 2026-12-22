"""Fill the database with sample products, customers, conversations, messages and orders.

Local databases only: it refuses to run anywhere else (e.g. Neon), so demo data and
the demo password never reach production. Needs the tables first.
Run from the backend folder:  uv run alembic upgrade head && uv run python -m db.seed
- If there are no products yet, it creates the sample categories and products.
- If there are no conversations yet, it creates the samples below.
- Any sample conversation that has no messages gets its sample chat,
  so a database seeded before messages existed is filled in too.
- If there are no orders yet, it creates the sample orders for the sample customers.
- If there are no human agents yet, it creates sample human agents who can log in with
  the password "omnishop". Create the real first admin on Neon with:
  python -m modules.agents.create_admin
Running it again changes nothing.
"""

from datetime import UTC, datetime, timedelta

from urllib.parse import urlsplit

import db.models  # noqa: F401  (registers every table for relationships)
from core.config import settings
from core.security import hash_password
from modules.agents.models import HumanAgent
from modules.conversations.models import Conversation, Message
from modules.customers.models import Customer, CustomerIdentity
from modules.orders.models import Order, OrderItem
from modules.orders.service import DEFAULT_DELIVERY_FEE
from modules.products.models import Category, Product

from db.database import NOT_MIGRATED, SessionLocal, database_is_migrated

# (name, initials, platform, title, minutes since last message)
SAMPLES = [
    ("John Doe", "JD", "whatsapp", "Order #12345 delayed", 15),
    ("Sara Khalil", "SK", "instagram", "Size exchange", 40),
    ("Omar Haddad", "OH", "facebook", "Payment failed", 75),
    ("Lina Nasser", "LN", "telegram", "Product availability", 60 * 20),
    ("Adam Smith", "AS", "whatsapp", "Discount code", 60 * 26),
    ("Maya Haddad", "MH", "whatsapp", "Delivery address change", 60 * 30),
    ("Emily Carter", "EC", "facebook", "Refund status", 60 * 24 * 3),
    ("Khaled Saleh", "KS", "instagram", "Gift wrapping", 60 * 24 * 5),
]

# Each conversation's chat, oldest first, keyed by its title.
# The last message lands on the conversation's last_message_at.
SAMPLE_MESSAGES: dict[str, list[tuple[str, str]]] = {
    "Order #12345 delayed": [
        ("customer", "Hi, my order #12345 was supposed to arrive yesterday."),
        ("agent", "Sorry about that! Let me check with the courier."),
        ("customer", "Thanks, any update?"),
    ],
    "Size exchange": [
        ("customer", "The hoodie I got is too small. Can I exchange it for a large?"),
        ("agent", "Of course! Is the hoodie unworn with the tags still on?"),
        ("customer", "Yes, tags are still on."),
    ],
    "Payment failed": [
        ("customer", "I tried to order but it says payment failed."),
        ("agent", "We only take cash on delivery, so no card is needed. Want me to place the order for you?"),
        ("customer", "Oh okay, yes please."),
    ],
    "Product availability": [
        ("customer", "Is the smart watch available in black?"),
        ("agent", "It's out of stock in black right now, but silver is available."),
        ("customer", "Can you tell me when black is back?"),
    ],
    "Discount code": [
        ("customer", "Do you have any discount codes?"),
        ("agent", "Orders over 50 JOD get free delivery at the moment."),
        ("customer", "Nice, thanks!"),
    ],
    "Delivery address change": [
        ("customer", "I need to change the delivery address on my order."),
        ("agent", "Sure, what's the new address?"),
        ("customer", "Al-Hussein St, building 12, Irbid."),
    ],
    "Refund status": [
        ("customer", "I returned an item last week. Where is my refund?"),
        ("agent", "We received it and the refund is being processed."),
        ("customer", "How long will it take?"),
    ],
    "Gift wrapping": [
        ("customer", "Can you gift wrap my order?"),
        ("agent", "Yes! Should we add a card with a message?"),
        ("customer", "Yes, 'Happy birthday, Lina!'"),
    ],
}

# (sku, category, name, description, price, stock, visible to AI)
# Stock covers every status: plenty, low and out of stock.
# Prices are whole units of the store currency.
SAMPLE_PRODUCTS = [
    ("APP-HOOD-M", "Apparel", "Classic Hoodie (M)", "Cotton fleece hoodie, medium.", 35, 24, True),
    ("APP-HOOD-L", "Apparel", "Classic Hoodie (L)", "Cotton fleece hoodie, large.", 35, 3, True),
    ("APP-TEE-WHT", "Apparel", "Basic T-Shirt (White)", "100% cotton crew neck.", 12, 60, True),
    ("APP-JKT-DNM", "Apparel", "Denim Jacket", "Classic fit, light wash.", 55, 0, True),
    ("ELC-WATCH-BLK", "Electronics", "Smart Watch (Black)", "Heart rate, GPS, 7-day battery.", 89, 0, True),
    ("ELC-WATCH-SLV", "Electronics", "Smart Watch (Silver)", "Heart rate, GPS, 7-day battery.", 89, 8, True),
    ("ELC-EARBUDS", "Electronics", "Wireless Earbuds", "Noise cancelling, charging case.", 45, 2, True),
    ("ELC-CHARGER", "Electronics", "65W USB-C Charger", "Fast charger for phones and laptops.", 20, 40, True),
    ("HOM-MUG", "Home", "Ceramic Mug", "350 ml, dishwasher safe.", 6, 100, True),
    ("HOM-CANDLE", "Home", "Scented Candle", "Vanilla, 40-hour burn.", 9, 15, True),
    ("HOM-THROW", "Home", "Knit Throw Blanket", "Soft acrylic knit, 130 x 170 cm.", 28, 5, False),
    (None, "Accessories", "Gift Wrapping", "Wrapping paper, ribbon and a card.", 2, 500, True),
    ("ACC-WALLET", "Accessories", "Leather Wallet", "Genuine leather, 6 card slots.", 25, 12, True),
    ("ACC-CAP", "Accessories", "Baseball Cap", "Adjustable strap, one size.", 10, 0, False),
]


def seed_products(db) -> None:
    categories: dict[str, Category] = {c.name: c for c in db.query(Category).all()}
    for sku, category_name, name, description, price, stock, visible_to_ai in SAMPLE_PRODUCTS:
        category = categories.get(category_name)
        if category is None:
            category = categories[category_name] = Category(name=category_name)
            db.add(category)
        db.add(
            Product(
                sku=sku,
                category=category,
                name=name,
                description=description,
                price=price,
                image_url=f"https://placehold.co/300?text={name.replace(' ', '+')}",
                stock_quantity=stock,
                visible_to_ai=visible_to_ai,
            )
        )
    print(f"Seeded {len(SAMPLE_PRODUCTS)} products in {len(categories)} categories.")


# Minutes between messages in a sample chat.
MESSAGE_GAP_MINUTES = 4


def seed_conversations(db) -> None:
    now = datetime.now(UTC)
    for name, initials, platform, title, minutes_ago in SAMPLES:
        customer = Customer(
            name=name,
            profile_picture_url=f"https://placehold.co/64?text={initials}",
        )
        customer.identities.append(
            CustomerIdentity(
                platform=platform,
                platform_user_id=f"{platform}-{initials.lower()}",
                username=name,
            )
        )
        db.add(
            Conversation(
                customer=customer,
                title=title,
                platform=platform,
                last_message_at=now - timedelta(minutes=minutes_ago),
            )
        )
    print(f"Seeded {len(SAMPLES)} conversations.")


def seed_messages(db) -> None:
    """Give each sample conversation with no messages its sample chat."""
    filled = 0
    for conversation in db.query(Conversation).all():
        chat = SAMPLE_MESSAGES.get(conversation.title)
        if not chat or conversation.messages:
            continue
        last = conversation.last_message_at
        for index, (sender, text) in enumerate(chat):
            minutes_before_last = (len(chat) - 1 - index) * MESSAGE_GAP_MINUTES
            conversation.messages.append(
                Message(
                    sender=sender,
                    text=text,
                    created_at=last - timedelta(minutes=minutes_before_last),
                )
            )
        filled += 1
    print(f"Seeded messages for {filled} conversations.")


# (customer, source, status, days since placed, days from placed to expected delivery,
#  recipient or None for the customer, phone, city, address details, [(sku, quantity)])
# Covers every status, plus one overdue order (Maya's: still shipped, date passed).
# The product stock above is the stock *after* these orders, so it isn't lowered here.
SAMPLE_ORDERS = [
    ("John Doe", "ai", "shipped", 6, 4, None, "+962 79 123 4567", "Amman",
     "Khalda, Wasfi Al-Tal St., Bldg 12, Apt 3", [("ELC-EARBUDS", 1), ("HOM-MUG", 2)]),
    ("John Doe", "human", "delivered", 30, 3, None, "+962 79 123 4567", "Amman",
     "Khalda, Wasfi Al-Tal St., Bldg 12, Apt 3", [("APP-TEE-WHT", 3)]),
    ("Sara Khalil", "ai", "delivered", 12, 3, None, "+962 78 234 5678", "Irbid",
     "University St., near Yarmouk University, Bldg 5", [("APP-HOOD-M", 1)]),
    ("Sara Khalil", "human", "pending", 0, 4, None, "+962 78 234 5678", "Irbid",
     "University St., near Yarmouk University, Bldg 5", [("APP-HOOD-L", 1)]),
    ("Omar Haddad", "human", "processing", 1, 4, None, "+962 77 345 6789", "Zarqa",
     "New Zarqa, 36th St., house 8", [("ELC-CHARGER", 1), ("ACC-WALLET", 1)]),
    ("Lina Nasser", "ai", "cancelled", 9, 4, None, "+962 79 456 7890", "Amman",
     "Abdoun, Cairo St., Bldg 4", [("ELC-WATCH-SLV", 1)]),
    ("Adam Smith", "ai", "returned", 15, 3, None, "+962 79 567 8901", "Aqaba",
     "Al-Rimal area, Bldg 20, Apt 7", [("HOM-CANDLE", 2), ("HOM-MUG", 1)]),
    ("Maya Haddad", "human", "shipped", 8, 3, None, "+962 78 678 9012", "Irbid",
     "Al-Hussein St., Bldg 12", [("HOM-THROW", 1)]),
    ("Emily Carter", "ai", "delivered", 20, 4, None, "+962 77 789 0123", "Salt",
     "Downtown, Hammam St., Bldg 3", [("ELC-WATCH-SLV", 1), ("ELC-CHARGER", 1)]),
    ("Khaled Saleh", "ai", "pending", 0, 5, "Lina Saleh", "+962 79 890 1234", "Amman",
     "Sweifieh, Prince Hashem St., Bldg 9, Apt 2", [("ACC-WALLET", 1), (None, 1)]),
]


def seed_orders(db) -> None:
    customers = {c.name: c for c in db.query(Customer).all()}
    # Gift Wrapping has no SKU, so it's looked up as None.
    products = {p.sku: p for p in db.query(Product).all()}
    now = datetime.now(UTC)
    created = 0
    for (name, source, status, days_ago, delivery_days, recipient, phone, city, details,
         lines) in SAMPLE_ORDERS:
        customer = customers.get(name)
        if customer is None or not customer.identities:
            continue
        placed_at = now - timedelta(days=days_ago, hours=2)
        items = [
            OrderItem(
                product_id=products[sku].id,
                name=products[sku].name,
                image_url=products[sku].image_url,
                price=products[sku].price,
                quantity=quantity,
                created_at=placed_at,
                updated_at=placed_at,
            )
            for sku, quantity in lines
        ]
        subtotal = sum(item.price * item.quantity for item in items)
        db.add(
            Order(
                customer=customer,
                status=status,
                payment_status="paid" if status == "delivered" else "unpaid",
                source=source,
                channel=customer.identities[0].platform,
                recipient_name=recipient or name,
                phone=phone,
                city=city,
                address_details=details,
                expected_delivery=(placed_at + timedelta(days=delivery_days)).date(),
                delivery_fee=DEFAULT_DELIVERY_FEE,
                total_amount=subtotal + DEFAULT_DELIVERY_FEE,
                order_items=items,
                created_at=placed_at,
                updated_at=placed_at,
            )
        )
        created += 1
    print(f"Seeded {created} orders.")


# Local development only (see the docstring at the top).
SAMPLE_AGENT_PASSWORD = "omnishop"

# (name, email, role, status). Same people as the frontend's dummyAgents.json.
SAMPLE_HUMAN_AGENTS = [
    ("Mohammad Abu Awad", "admin@omnishop.example", "admin", "active"),
    ("Rana Saleh", "rana@omnishop.example", "agent", "active"),
    ("Yazan Odeh", "yazan@omnishop.example", "agent", "active"),
    ("Dana Haddad", "dana@omnishop.example", "agent", "invited"),
    ("Khaled Nasser", "khaled@omnishop.example", "agent", "deactivated"),
]


def is_local_database() -> bool:
    host = urlsplit(settings.DATABASE_URL).hostname
    return host in {"localhost", "127.0.0.1", "::1"}


def seed_human_agents(db) -> None:
    password_hash = hash_password(SAMPLE_AGENT_PASSWORD)
    for name, email, role, status in SAMPLE_HUMAN_AGENTS:
        db.add(
            HumanAgent(
                name=name,
                email=email,
                role=role,
                status=status,
                # An invited agent hasn't chosen a password yet. (Their sample invite
                # has no link; renew it on the Agents page to get one.)
                password_hash=None if status == "invited" else password_hash,
            )
        )
    print(
        f"Seeded {len(SAMPLE_HUMAN_AGENTS)} human agents. "
        f'Log in as admin@omnishop.example with the password "{SAMPLE_AGENT_PASSWORD}".'
    )


def seed() -> None:
    if not is_local_database():
        raise SystemExit(
            "The demo seed only runs on a local database (localhost). "
            "Production starts empty: create the first admin with python -m modules.agents.create_admin"
        )
    if not database_is_migrated():
        raise SystemExit(NOT_MIGRATED)
    db = SessionLocal()
    try:
        if db.query(Product).first() is None:
            seed_products(db)
            db.flush()
        else:
            print("Database already has products; skipping them.")
        if db.query(Conversation).first() is None:
            seed_conversations(db)
            db.flush()
        else:
            print("Database already has conversations; skipping them.")
        seed_messages(db)
        db.flush()
        if db.query(Order).first() is None:
            seed_orders(db)
        else:
            print("Database already has orders; skipping them.")
        if db.query(HumanAgent).first() is not None:
            print("Database already has human agents; skipping them.")
        else:
            seed_human_agents(db)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    seed()
