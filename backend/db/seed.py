"""Fill a local database with a sample product catalog: categories and products.

Only business data an admin would type in on the Products page anyway. No customers,
conversations, orders or logins: customers come only from channels, even locally.
To get them, simulate a channel message (scripts/simulate_webhook.py), use the Test
Customer chat in the Agent Console, or message the Page through the tunnel.
Create your login with:  uv run python -m modules.agents.create_admin "Name" you@example.com

Local databases only: it refuses to run anywhere else (e.g. Neon). Needs the tables first.
Run from the backend folder:  uv run alembic upgrade head && uv run python -m db.seed
If there are products already, it changes nothing.
"""

from urllib.parse import urlsplit

import db.models  # noqa: F401  (registers every table for relationships)
from core.config import settings
from modules.products.models import Category, Product

from db.database import NOT_MIGRATED, SessionLocal, database_is_migrated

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


def is_local_database() -> bool:
    host = urlsplit(settings.DATABASE_URL).hostname
    return host in {"localhost", "127.0.0.1", "::1"}


def seed() -> None:
    if not is_local_database():
        raise SystemExit(
            "The sample catalog only goes into a local database (localhost). "
            "Production starts empty: add products on the Products page."
        )
    if not database_is_migrated():
        raise SystemExit(NOT_MIGRATED)
    db = SessionLocal()
    try:
        if db.query(Product).first() is not None:
            print("Database already has products; nothing to add.")
            return
        seed_products(db)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    seed()
