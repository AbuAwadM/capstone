"""Fill the database with sample products, customers, conversations and messages.

Run from the backend folder:  python -m db.seed
- If there are no products yet, it creates the sample categories and products.
- If there are no conversations yet, it creates the samples below.
- Any sample conversation that has no messages gets its sample chat,
  so a database seeded before messages existed is filled in too.
Running it again changes nothing.
"""

from datetime import UTC, datetime, timedelta

import modules.customers.models  # noqa: F401  (registers Customer for relationships)
from modules.conversations.models import Conversation, Message
from modules.customers.models import Customer, CustomerIdentity
from modules.products.models import Category, Product

from db.database import SessionLocal, create_tables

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


def seed() -> None:
    create_tables()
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
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    seed()
